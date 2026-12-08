import { describe, expect, it } from "vitest";
import { dubaiDayStart, inWindow, nextWindowStart } from "@/server/email/outreach/window";
import { firstName, renderTemplate, unfilledTags } from "@/server/email/outreach/merge";
import { preSendCheck } from "@/server/email/outreach/gate";

const W = { sendStartHour: 9, sendEndHour: 18, weekdaysOnly: true };
// 2026-12-08 is a Tuesday. Dubai is UTC+4.
const utc = (s: string) => new Date(`${s}Z`);

describe("send window (Dubai time)", () => {
  it("is open on a weekday in office hours", () => {
    expect(inWindow(utc("2026-12-08T06:00:00"), W)).toBe(true); // 10:00 Dubai
    expect(inWindow(utc("2026-12-08T14:30:00"), W)).toBe(false); // 18:30 Dubai
    expect(inWindow(utc("2026-12-08T04:59:00"), W)).toBe(false); // 08:59 Dubai
  });
  it("is closed at the weekend (Saturday and Sunday)", () => {
    expect(inWindow(utc("2026-12-12T06:00:00"), W)).toBe(false); // Saturday
    expect(inWindow(utc("2026-12-13T06:00:00"), W)).toBe(false); // Sunday
    expect(inWindow(utc("2026-12-12T06:00:00"), { ...W, weekdaysOnly: false })).toBe(true);
  });
  it("finds the next opening", () => {
    expect(nextWindowStart(utc("2026-12-08T15:00:00"), W).toISOString()).toBe("2026-12-09T05:00:00.000Z"); // Tue 19:00 -> Wed 09:00
    expect(nextWindowStart(utc("2026-12-11T15:00:00"), W).toISOString()).toBe("2026-12-14T05:00:00.000Z"); // Fri 19:00 -> Mon 09:00
    const open = utc("2026-12-08T07:15:00");
    expect(nextWindowStart(open, W)).toBe(open);
  });
  it("starts the day at Dubai midnight", () => {
    expect(dubaiDayStart(utc("2026-12-08T21:30:00")).toISOString()).toBe("2026-12-08T20:00:00.000Z"); // 01:30 on the 9th
  });
});

describe("merge tags", () => {
  it("fills known tags and leaves missing ones visible", () => {
    const out = renderTemplate("Hi {{firstName}}, villas in {{ area }}? {{senderName}}", { firstName: "Omar", senderName: "Sara" });
    expect(out).toBe("Hi Omar, villas in {{ area }}? Sara");
    expect(unfilledTags(out)).toEqual(["area"]);
  });
  it("takes a tidy first name", () => {
    expect(firstName("  omar haddad ")).toBe("Omar");
    expect(firstName("")).toBe("");
  });
});

describe("pre-send check", () => {
  const ok = { to: "omar@buyer.example", subject: "villas in the marina", body: "Hi Omar, two ready villas this month. Want the plans?" };
  it("passes a good email", () => expect(preSendCheck(ok, new Set())).toEqual([]));
  it("stops do-not-contact addresses and domains", () => {
    expect(preSendCheck(ok, new Set(["omar@buyer.example"]))).toHaveLength(1);
    expect(preSendCheck(ok, new Set(["buyer.example"]))).toHaveLength(1);
  });
  it("stops unfilled tags, empty parts and bad addresses", () => {
    expect(preSendCheck({ ...ok, body: "Hi {{firstName}}, two ready villas this month." }, new Set())[0]).toContain("{{firstName}}");
    expect(preSendCheck({ ...ok, subject: " " }, new Set())).toContain("The subject is empty.");
    expect(preSendCheck({ ...ok, to: "not-an-email" }, new Set())).toContain("The address isn't a valid email.");
  });
});
