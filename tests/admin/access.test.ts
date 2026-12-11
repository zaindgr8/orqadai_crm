import { beforeEach, describe, expect, it, vi } from "vitest";
import { parseAccess } from "@/server/admin-access";
import { addMonths, dubaiDay } from "@/lib/plan-dates";

const form = (o: Record<string, string | string[] | undefined>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(o)) for (const x of [v ?? []].flat()) fd.append(k, x);
  return fd;
};
const ok = { name: "Acme", products: ["crm", "engage"], modules: ["calls"], seats: "5", accessUntil: "2027-01-31", annualPrice: "12,500" };

describe("package and access form", () => {
  it("reads everything, ending the last day at midnight in Dubai", () => {
    const r = parseAccess(form(ok));
    expect(r).toMatchObject({ data: { products: ["crm", "engage"], modules: ["calls"], seats: 5, annualPrice: 12500, packageId: null } });
    expect("data" in r && r.data.accessUntil?.toISOString()).toBe("2027-01-31T19:59:59.000Z");
  });
  it("no end date and no price are fine", () => {
    expect(parseAccess(form({ ...ok, accessUntil: "", annualPrice: "" }))).toMatchObject({ data: { accessUntil: null, annualPrice: null } });
  });
  it("drops Engage's parts without Engage", () => {
    expect(parseAccess(form({ ...ok, products: ["crm"], autoListing: "on" }))).toMatchObject({ data: { modules: [], autoListing: false } });
  });
  it("refuses nothing, hidden products, bad seats, and Engage with no parts", () => {
    for (const bad of [{ products: [] }, { products: ["seo"] }, { seats: "0" }, { seats: "1.5" }, { modules: [] }, { accessUntil: "nope" }, { annualPrice: "free" }, { packageId: "x" }])
      expect(parseAccess(form({ ...ok, ...bad }))).toHaveProperty("error");
  });
});

describe("plan dates", () => {
  it("adds months without spilling over", () => {
    expect(addMonths("2027-01-31", 1)).toBe("2027-02-28");
    expect(addMonths("2026-12-11", 12)).toBe("2027-12-11");
    expect(addMonths("2026-12-11", 1)).toBe("2027-01-11");
  });
  it("uses Dubai's date", () => expect(dubaiDay(Date.parse("2026-12-11T21:00:00Z"))).toBe("2026-12-12"));
});

describe("keeping Engage in step", () => {
  type Ws = Record<string, unknown> & { id: string };
  let ws: Ws | null;
  const calls: { path: string; method: string; body: Record<string, unknown> }[] = [];
  const org = { id: "0e588767-4b01-4148-970f-fa2832f3c2e3", name: "Acme" };
  const owner = { name: "Sam", email: "sam@acme.test" };

  beforeEach(() => {
    vi.resetModules();
    calls.length = 0;
    delete (globalThis as { __wsCache?: unknown }).__wsCache;
    process.env.ENGAGE_SUPABASE_URL = "https://engage.test";
    process.env.ENGAGE_SUPABASE_SECRET_KEY = "k";
    ws = { id: "acme", name: "Acme", status: "active", plan: "starter", modules: ["whatsapp"], features: ["other"], is_primary: false, contact_name: "", contact_email: "", config: { crm: { orgId: org.id, url: "" } }, secrets: null, notes: "", created_at: "2026-01-01", approved_at: null, approved_by: null };
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      const path = url.split("/rest/v1/")[1];
      const method = init.method ?? "GET";
      const body = init.body ? JSON.parse(String(init.body)) : {};
      if (method !== "GET") calls.push({ path, method, body });
      if (path.startsWith("workspaces") && method === "POST") ws = { ...body, config: {}, secrets: null, features: [], notes: "", is_primary: false, created_at: "2026-01-01" };
      if (path.startsWith("workspaces") && method === "PATCH") ws = { ...ws!, ...body };
      return new Response(JSON.stringify(path.startsWith("workspaces") && ws && !(path.includes("&select=id") && path.startsWith("workspaces?id") ) ? (path.includes("orgId") && !(ws.config as { crm?: unknown })?.crm ? [] : [ws]) : []));
    });
  });
  const sync = async (o: object) => (await import("@/engage/lib/tenant/companies")).syncCompanyEngage({ org, owner, on: true, ...o });

  it("sets the parts, keeps other features, and tells the owner's account", async () => {
    expect(await sync({ modules: ["whatsapp", "calls"], autoListing: true })).toBeNull();
    expect(calls[0].body).toMatchObject({ status: "active", modules: ["whatsapp", "calls"], features: ["other", "proptech_auto_listing"] });
    expect(calls[1]).toMatchObject({ path: "app_users?workspace_id=eq.acme&role=eq.owner", body: { modules: ["whatsapp", "calls"] } });
  });
  it("pauses when the company may not use it, leaving the parts alone", async () => {
    expect(await sync({ on: false, modules: ["calls"] })).toBeNull();
    expect(calls).toHaveLength(1);
    expect(calls[0].body).toMatchObject({ status: "suspended" });
    expect(calls[0].body).not.toHaveProperty("modules");
  });
  it("never pauses our own workspace", async () => {
    ws!.is_primary = true;
    await sync({ on: false });
    expect(calls.every((c) => !("status" in c.body))).toBe(true);
  });
  it("sets Engage up the first time, and not for companies without it", async () => {
    ws = null;
    expect(await sync({ on: false })).toBeNull();
    expect(calls).toHaveLength(0);
    expect(await sync({ modules: ["calls"] })).toBeNull();
    expect(calls[0]).toMatchObject({ method: "POST", path: "workspaces" });
    expect(ws).toMatchObject({ status: "active", modules: ["calls"], config: { crm: { orgId: org.id } } });
  });
  it("says when there's no owner", async () => {
    ws = null;
    expect(await sync({ owner: null })).toMatch(/owner/);
  });
});
