import { compareProject, type Market } from "@/lib/market";
import { areaName, type ReellyProjectDetail } from "@/server/reelly";

/** This project's homes next to registered sales in its community, or null when there's nothing fair to compare. */
export function projectMarket(p: ReellyProjectDetail, market: Market) {
  // Reelly keeps sold homes in this list: a price outside the project's current range is one of those.
  const current = (n: number | null) => (n && (!p.min_price || n >= p.min_price * 0.99) && (!p.max_price || n <= p.max_price * 1.01) ? n : null);
  const flats = (p.typical_units ?? []).filter((u) => !/villa|town|penthouse|duplex|office|retail|shop|plot/i.test(u.unit_type ?? ""));
  return compareProject(market, areaName(p), flats.map((u) => ({ bedrooms: u.bedrooms, price: current(u.from_price_aed), sizeSqft: u.from_size_sqft })));
}
