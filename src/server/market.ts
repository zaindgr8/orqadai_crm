import "server-only";
import snapshot from "@/data/market-snapshot.json";
import { marketRows, type Market, type MarketRow } from "@/lib/market";

/**
 * Prices and rents by community, from Data Dubai's weekly summary of Dubai Land Department records
 * (CC BY 4.0: every screen showing them credits it, see /market-data). Read once a day; if their file
 * can't be reached or looks wrong, the copy saved with the app is used instead.
 */
const REPO = "https://raw.githubusercontent.com/datadubai/dubai-real-estate-dld/main";
const DAY = 86_400;
const KEEP_MS = 6 * 3_600_000;
const RETRY_MS = 10 * 60_000;

type Packed = [community: string, slug: string, beds: number, sales: number, rents: number, price: number | null, psf: number | null, rent: number | null];
const saved: Market = {
  through: snapshot.through,
  rows: (snapshot.rows as Packed[]).map(([community, slug, beds, sales, rents, price, psf, rent]): MarketRow => ({ community, slug, beds, sales, rents, price, psf, rent })),
};

let kept: { until: number; market: Market } | null = null;

async function read(path: string) {
  const r = await fetch(`${REPO}/${path}`, { next: { revalidate: DAY }, signal: AbortSignal.timeout(4000) });
  if (!r.ok) throw new Error(`${path}: ${r.status}`);
  return r.text();
}

export async function getMarket(): Promise<Market> {
  if (kept && kept.until > Date.now()) return kept.market;
  let market = saved;
  let ok = false;
  try {
    const [csv, readme] = await Promise.all([read("data/community_bedrooms.csv"), read("README.md")]);
    const rows = marketRows(csv);
    const through = /Data through:\**\s*(\d{4}-\d{2}-\d{2})/.exec(readme)?.[1];
    // A much shorter file than usual, or one older than ours, means something went wrong on their side.
    if (rows.length >= saved.rows.length * 0.6 && through && through >= saved.through) {
      market = { rows, through };
      ok = true;
    }
  } catch (e) {
    console.warn("[market] using the saved figures:", e instanceof Error ? e.message : e);
  }
  kept = { market, until: Date.now() + (ok ? KEEP_MS : RETRY_MS) };
  return market;
}
