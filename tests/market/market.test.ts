import { describe, expect, it } from "vitest";
import snapshot from "@/data/market-snapshot.json";
import { checkPrice, compareProject, findCommunity, marketRows, parseCsv, type Home, type Market, type MarketRow } from "@/lib/market";

const row = (o: Partial<MarketRow>): MarketRow => ({ community: "Dubai Marina", slug: "dubai-marina", beds: 2, sales: 600, rents: 900, price: 2_500_000, psf: 1900, rent: 135_000, ...o });
const m: Market = { through: "2026-12-04", rows: [row({}), row({ beds: 5, sales: 10, rents: 5 }), row({ community: "Arabian Ranches - 1", slug: "arabian-ranches-1", beds: 3 }), row({ community: "DAMAC Hills", slug: "damac-hills" }), row({ community: "DAMAC Hills 2", slug: "damac-hills-2" })] };
const home = (o: Partial<Home> = {}): Home => ({ purpose: "sale", area: "Dubai Marina", propertyType: "Apartment", bedrooms: 2, sizeSqft: 1000, price: 1_900_000, ...o });
const all = (snapshot.rows as [string, string][]).map(([community, slug]) => row({ community, slug }));

describe("reading the figures", () => {
  it("copes with quotes and commas", () => expect(parseCsv('a,b\r\n"x, ""y""",2\r\n')).toEqual([{ a: 'x, "y"', b: "2" }]));
  it("keeps good rows, drops odd ones, and leaves gaps empty", () => {
    const rows = marketRows("community,community_slug,code,n,price_median,psf_median,rent_median,n_rents\nX,x,Studio,50,,1500.6,40000,90\nX,x,Penthouse,50,1,1,1,1\nX,x,12 B/R,5,1,1,1,1\n");
    expect(rows).toEqual([{ community: "X", slug: "x", beds: 0, sales: 50, rents: 90, price: null, psf: 1501, rent: 40000 }]);
  });
});

describe("which community", () => {
  it.each([["JVC", "jumeirah-village-circle"], ["Jumeirah Village Circle (JVC)", "jumeirah-village-circle"], ["Marina Gate, Dubai Marina", "dubai-marina"], ["downtown dubai", "downtown-dubai"], ["Downtown", "downtown-dubai"],
    ["Dubai Hills", "dubai-hills-estate"], ["Damac Hills 2", "damac-hills-2"], ["Damac Hills", "damac-hills"], ["JBR", "jumeriah-beach-residence-jbr"], ["Palm Jebel Ali", "palm-jabal-ali"], ["Dubai Silicon Oasis", "silicon-oasis"], ["Business Bay", "business-bay"], ["Downtown Jebel Ali", "down-town-jabal-ali"]])("%s", (area, slug) => expect(findCommunity(all, area)).toBe(slug));
  it.each(["Dubai", "Dubai South", "Meydan", "Abu Dhabi", "", null])("leaves %s alone", (a) => expect(findCommunity(all, a)).toBeNull());
});

describe("the check", () => {
  it.each([[1_900_000, "in_line", 0], [2_090_000, "in_line", 10], [2_200_000, "above", 16], [1_500_000, "below", -21], [5_000_000, "far", 163]])("%d is %s", (price, verdict, percent) =>
    expect(checkPrice(m, home({ price }))).toMatchObject({ ok: true, basis: "psf", verdict, percent }));
  it("uses the whole price without a size, and yearly rent for rentals", () => {
    expect(checkPrice(m, home({ sizeSqft: null, price: 2_500_000 }))).toMatchObject({ basis: "price", percent: 0 });
    expect(checkPrice(m, home({ purpose: "rent", price: 162_000 }))).toMatchObject({ basis: "rent", percent: 20, rent: null });
  });
  it("says what's missing instead of guessing", () => {
    expect(checkPrice(m, home({ bedrooms: null, price: null }))).toEqual({ ok: false, reason: "missing", need: "the number of bedrooms and the price" });
    expect(checkPrice(m, home({ area: "Nowhere" }))).toMatchObject({ reason: "area" });
    expect(checkPrice(m, home({ bedrooms: 5 }))).toMatchObject({ reason: "few" });
    expect(checkPrice(m, home({ bedrooms: 1 }))).toMatchObject({ reason: "few" });
  });
  it("never compares a villa with flats, or a flat with villas", () => {
    expect(checkPrice(m, home({ propertyType: "Villa" }))).toMatchObject({ reason: "type" });
    expect(checkPrice(m, home({ area: "Arabian Ranches", bedrooms: 3 }))).toMatchObject({ reason: "type" });
    expect(checkPrice(m, home({ area: "Arabian Ranches", bedrooms: 3, propertyType: "Villa" }))).toMatchObject({ ok: true });
    expect(checkPrice(m, home({ propertyType: "Office" }))).toMatchObject({ reason: "type" });
  });
});

describe("a project", () => {
  it("lines its homes up by bedrooms, leaving out what can't be compared", () => {
    const u = (bedrooms: number, price: number | null, sizeSqft: number | null) => ({ bedrooms, price, sizeSqft });
    expect(compareProject(m, "Dubai Marina", [u(2, 2_000_000, 1000), u(2, 2_200_000, 1000), u(2, null, 900), u(5, 9_000_000, 5000), u(1, 1, 1)]))
      .toEqual({ community: "Dubai Marina", lines: [{ beds: 2, from: 2_000_000, psf: 2000, typicalPsf: 1900, rent: 135_000 }] });
    expect(compareProject(m, "Abu Dhabi", [u(2, 1, 1)])).toBeNull();
  });
});
