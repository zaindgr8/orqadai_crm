import { describe, expect, it } from "vitest";
import { makesLoop, reportsUnder, visibleTeam } from "@/lib/team";

const people = [
  { id: "owner", managerId: null },
  { id: "head", managerId: null },
  { id: "m1", managerId: "head" },
  { id: "m2", managerId: "head" },
  { id: "a1", managerId: "m1" },
  { id: "a2", managerId: "m2" },
];

describe("team hierarchy", () => {
  it("gathers everyone below, at any depth", () => {
    expect(reportsUnder("head", people).sort()).toEqual(["a1", "a2", "m1", "m2"]);
    expect(reportsUnder("m1", people)).toEqual(["a1"]);
    expect(reportsUnder("a1", people)).toEqual([]);
  });

  it("survives a loop and refuses to make one", () => {
    expect(reportsUnder("x", [{ id: "x", managerId: "y" }, { id: "y", managerId: "x" }])).toEqual(["y"]);
    expect(makesLoop("head", "a1", people)).toBe(true);
    expect(makesLoop("m1", "m1", people)).toBe(true);
    expect(makesLoop("a1", "m2", people)).toBe(false);
  });

  it("shows each person only their own side of the company", () => {
    expect(visibleTeam({ id: "owner", role: "owner" }, people)).toBeNull();
    expect(visibleTeam({ id: "m1", role: "manager" }, people)).toEqual(["m1", "a1"]);
    expect(visibleTeam({ id: "a1", role: "agent" }, people)).toEqual(["a1"]);
  });

  it("leaves managers seeing everyone until the owner sets up who reports to whom", () => {
    expect(visibleTeam({ id: "m1", role: "manager" }, people.map((p) => ({ ...p, managerId: null })))).toBeNull();
    expect(visibleTeam({ id: "a1", role: "agent" }, [])).toEqual(["a1"]);
  });
});
