import { describe, expect, it } from "vitest";
import { groupDuplicates, mergeLeads, sameContact } from "@/lib/duplicates";
import { DEFAULT_QUERY, leadHref, leadParams, parseLeadQuery } from "@/lib/lead-view";
import { csvCell } from "@/lib/csv";

describe("lead view addresses", () => {
  it("round-trips", () => {
    const q = parseLeadQuery({ q: "marina", view: "hot", status: "viewing", sort: "name", dir: "desc", layout: "board", page: "3" });
    expect(parseLeadQuery(Object.fromEntries(new URLSearchParams(leadParams(q, { page: 3 }))))).toEqual(q);
  });
  it("ignores nonsense", () => {
    expect(parseLeadQuery({ view: "constructor", status: "toString", sort: "x", agent: "' or 1=1", page: "-2", q: ["a"] })).toEqual(DEFAULT_QUERY);
  });
  it("keeps the plain page plain and starts changes at page 1", () => {
    expect(leadHref(DEFAULT_QUERY)).toBe("/leads");
    expect(leadHref({ ...DEFAULT_QUERY, page: 4 }, { view: "hot" })).toBe("/leads?view=hot");
  });
});

describe("duplicates", () => {
  const c = (id: string, phone: string | null, email: string | null) => ({ id, phone, email });
  it("groups by phone or email, joined through a third lead", () => {
    const g = groupDuplicates([c("a", "971501", null), c("b", "971501", "X@y.com"), c("d", null, " x@Y.com "), c("e", null, null), c("f", null, ""), c("g", "1", "")]);
    expect(g.map((x) => x.map((l) => l.id))).toEqual([["a", "b", "d"]]);
  });
  it("never matches blanks", () => expect(sameContact(c("a", null, ""), c("b", null, ""))).toBe(false));
  const lead = (o: object) => ({ phone: null, email: null, propertyType: null, area: null, bedrooms: null, budgetMin: null, budgetMax: null, message: null, externalRef: null, status: "contacted", assignedToId: "u1", firstResponseAt: null as Date | null, lastActivityAt: new Date(5), createdAt: new Date(5), ...o });
  it("fills gaps without replacing what's there", () => {
    const m = mergeLeads(lead({ area: "JVC", budgetMax: 100 }), lead({ area: "Marina", email: "a@b.c", bedrooms: 0, budgetMin: 900, status: "won", assignedToId: "u2" }));
    expect(m).toEqual({ email: "a@b.c", bedrooms: 0 });
  });
  it("keeps the first reply, the latest activity and the furthest stage of a new lead", () => {
    const m = mergeLeads(lead({ status: "new" }), lead({ status: "viewing", firstResponseAt: new Date(2), lastActivityAt: new Date(9), createdAt: new Date(1) }));
    expect(m).toEqual({ status: "viewing", firstResponseAt: new Date(2), lastActivityAt: new Date(9), createdAt: new Date(1) });
    expect(mergeLeads(lead({ status: "new" }), lead({ status: "lost" })).status).toBeUndefined();
  });
});

describe("csv", () => {
  it("quotes and disarms formulas", () => {
    expect(csvCell('a "b", c')).toBe('"a ""b"", c"');
    expect(csvCell("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(csvCell(-5)).toBe("-5");
    expect(csvCell(null)).toBe("");
  });
});
