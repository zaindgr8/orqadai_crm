/**
 * Fair-price check: how an asking price compares with what similar homes in the same community were
 * registered at with the Dubai Land Department over the last 12 months. Pure logic; the figures are
 * loaded in src/server/market.ts.
 */
export type MarketRow = {
  community: string;
  slug: string;
  beds: number;
  /** Registered sales behind the sale figures, and tenancy contracts behind the rent. */
  sales: number;
  rents: number;
  price: number | null;
  psf: number | null;
  rent: number | null;
};
export type Market = { rows: MarketRow[]; through: string };

/** Fewer deals than this say too little to judge a price by. */
export const MIN_SALES = 20;
export const MIN_RENTS = 30;
/** Within this much of typical counts as in line. */
const IN_LINE = 0.1;
/** Further off than this is more often a typing mistake or an unusual home than a price. */
const FAR_OFF = 0.5;

/** Rows of a CSV file as records keyed by its header. Handles quoted cells. */
export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n") { row.push(cell.replace(/\r$/, "")); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  if (cell || row.length) rows.push([...row, cell]);
  const [head = [], ...body] = rows;
  return body.filter((r) => r.length === head.length).map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]])));
}

const num = (s: string | undefined) => {
  const n = Number(s);
  return s && Number.isFinite(n) && n > 0 ? Math.round(n) : null;
};

/** The community-by-bedrooms file, with anything unexpected left out. */
export function marketRows(csv: string): MarketRow[] {
  return parseCsv(csv).flatMap((r) => {
    const beds = r.code === "Studio" ? 0 : Number(/^(\d) B\/R$/.exec(r.code ?? "")?.[1] ?? NaN);
    if (!Number.isInteger(beds) || !r.community || !r.community_slug) return [];
    return [{ community: tidy(r.community), slug: r.community_slug, beds, sales: num(r.n) ?? 0, rents: num(r.n_rents) ?? 0, price: num(r.price_median), psf: num(r.psf_median), rent: num(r.rent_median) }];
  });
}

/** The Land Department's names as people write them: "DAMAC HILLS" → "DAMAC Hills". */
function tidy(name: string) {
  const s = name === name.toUpperCase() ? name.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase()).replace(/\bDamac\b/g, "DAMAC") : name;
  return s.replace(/^DownTown\b/, "Downtown").replace("Jumeriah", "Jumeirah").slice(0, 80);
}

const squash = (s: string) => s.toLowerCase().replace(/&/g, "and").replace(/\bj[ea]be?l\b/g, "jabal").replace(/[^a-z0-9]/g, "").replace(/^dubai(?=.{4})/, "");

// Everyday names whose Land Department name is different. Names that could mean several places
// ("Dubai South", "Meydan", "Dubailand") are left out on purpose: no answer beats a wrong one.
const ALIASES: Record<string, string> = {
  jvc: "jumeirah-village-circle", jvt: "jumeirah-village-triangle", jlt: "jumeirah-lakes-towers",
  jbr: "jumeriah-beach-residence-jbr", jumeirahbeachresidence: "jumeriah-beach-residence-jbr", jumeirahbeachresidences: "jumeriah-beach-residence-jbr",
  difc: "dubai-international-financial-center", internationalfinancialcentre: "dubai-international-financial-center",
  hills: "dubai-hills-estate", dubaihills: "dubai-hills-estate", hillsestate: "dubai-hills-estate", downtown: "downtown-dubai", downtowndubai: "downtown-dubai",
  siliconoasis: "silicon-oasis", dso: "silicon-oasis", impz: "international-media-production-zone", productioncity: "international-media-production-zone",
  dlrc: "dubai-land-residence-complex", landresidencecomplex: "dubai-land-residence-complex", dubailandresidencecomplex: "dubai-land-residence-complex",
  landresidence: "dubai-land-residence-complex", dwc: "dubai-world-central", tecom: "barsha-heights", emaarbeachfront: "dubai-harbour",
  islands: "palm-deira", dubaiislands: "palm-deira", deiraislands: "palm-deira", akoyaoxygen: "damac-hills-2", akoya: "damac-hills", akoyabydamac: "damac-hills",
  arabianranches: "arabian-ranches-1", arabianranches2: "arabian-ranches-ii", thesprings: "emirates-living", springs: "emirates-living", themeadows: "emirates-living",
  meadows: "emirates-living", thelakes: "emirates-living", emirateshills: "emirates-living", greens: "the-greens", portdelamer: "la-mer", liwan: "liwan1",
  healthcarecity2: "dubai-health-care-city-phase-2", nshamatownsquare: "town-square", bluewaters: "bluewaters-island", jumeirahgolfestate: "jumeirah-golf-estates",
  marina: "dubai-marina", creekharbour: "dubai-creek-harbour", thelagoons: "dubai-creek-harbour", theworldislands: "the-world", sportscity: "dubai-sports-city",
  studiocity: "dubai-studio-city", maritimecity: "dubai-maritime-city", sciencepark: "dubai-science-park", jabalalidowntown: "down-town-jabal-ali",
  dowtownjabalali: "down-town-jabal-ali", downtownjabalali: "down-town-jabal-ali", expocitydubai: "expo-city", meydanone: "meydan-one-community", festivalcity: "festival-city",
  district11: "mohammed-bin-rashid-al-maktoum-district-11", mbrdistrict11: "mohammed-bin-rashid-al-maktoum-district-11", mohammedbinrashidcitydistrict11: "mohammed-bin-rashid-al-maktoum-district-11",
};

/** The community an agent's free-typed area means, or null when that isn't clear. */
export function findCommunity(rows: MarketRow[], area: string | null | undefined): string | null {
  if (!area?.trim()) return null;
  const slugs = new Map(rows.flatMap((r) => [[squash(r.community), r.slug], [squash(r.slug), r.slug]] as const));
  const known = new Set(rows.map((r) => r.slug));
  const inBrackets = [...area.matchAll(/\(([^)]+)\)/g)].map((m) => m[1]);
  // "Marina Gate, Dubai Marina" and "Jumeirah Village Circle (JVC)" name the community in one of their parts.
  const parts = [area, area.replace(/\([^)]*\)/g, ""), ...inBrackets, ...area.split(/[,/|]| - /)];
  for (const part of parts) {
    const raw = part.toLowerCase().replace(/[^a-z0-9]/g, "");
    const k = squash(part);
    if (!k) continue;
    const alias = ALIASES[raw] ?? ALIASES[k];
    if (alias && known.has(alias)) return alias;
    const hit = slugs.get(k);
    if (hit) return hit;
  }
  return null;
}

/** Communities of villas and townhouses. Elsewhere the figures are mostly flats. */
const VILLAS = /^(arabian-ranches|emirates-living|damac-hills-2|damac-lagoons|mudon|the-valley|tilal-al-ghaf|jumeirah-park|jumeirah-islands|jumeirah-golf-estates|the-villa$|800-villas|falcon-city|dubai-hills-(maple|sidra)|al-waha-villas|palm-jabal-ali|rukan|nad-al-sheba-gardens|the-sustainable-city|jabal-ali-village)/;

export type Home = { purpose: "sale" | "rent"; area: string | null; propertyType: string | null; bedrooms: number | null; sizeSqft: number | null; price: number | null };
export type MarketCheck =
  | { ok: false; reason: "missing" | "area" | "type" | "few" ; need?: string }
  | {
      ok: true;
      community: string;
      beds: number;
      /** Compared per square foot, or on the whole price when the size isn't known. */
      basis: "psf" | "price" | "rent";
      asking: number;
      typical: number;
      /** +12 means 12% above typical. */
      percent: number;
      verdict: "in_line" | "above" | "below" | "far";
      /** What this home would cost at the typical rate. */
      typicalTotal: number;
      deals: number;
      rent: number | null;
    };

export function checkPrice(market: Market, h: Home): MarketCheck {
  const missing = [!h.area?.trim() && "the area", h.bedrooms == null && "the number of bedrooms", !h.price && "the price"].filter(Boolean) as string[];
  if (missing.length) return { ok: false, reason: "missing", need: missing.join(" and ") };
  const slug = findCommunity(market.rows, h.area);
  if (!slug) return { ok: false, reason: "area" };
  const type = h.propertyType?.toLowerCase() ?? "";
  if (/office|retail|shop|warehouse|plot|land|commercial|hotel|penthouse|whole building|full floor/.test(type)) return { ok: false, reason: "type" };
  if (type && /villa|town ?house/.test(type) !== VILLAS.test(slug)) return { ok: false, reason: "type" };
  const row = market.rows.find((r) => r.slug === slug && r.beds === h.bedrooms);
  if (!row) return { ok: false, reason: "few" };

  const basis = h.purpose === "rent" ? "rent" : h.sizeSqft && row.psf ? "psf" : "price";
  const typical = basis === "rent" ? row.rent : basis === "psf" ? row.psf : row.price;
  const deals = basis === "rent" ? row.rents : row.sales;
  if (!typical || deals < (basis === "rent" ? MIN_RENTS : MIN_SALES)) return { ok: false, reason: "few" };
  const asking = basis === "psf" ? h.price! / h.sizeSqft! : h.price!;
  const off = Math.round((asking / typical - 1) * 1000) / 1000;
  return {
    ok: true, community: row.community, beds: row.beds, basis, asking: Math.round(asking), typical, deals,
    percent: Math.round(off * 100),
    verdict: Math.abs(off) > FAR_OFF ? "far" : off > IN_LINE ? "above" : off < -IN_LINE ? "below" : "in_line",
    typicalTotal: basis === "psf" ? Math.round((typical * h.sizeSqft!) / 1000) * 1000 : typical,
    rent: h.purpose === "sale" && row.rents >= MIN_RENTS ? row.rent : null,
  };
}

export type ProjectLine = { beds: number; from: number; psf: number; typicalPsf: number; rent: number | null };

/** An off-plan project's homes next to registered sales in its community, by bedrooms. */
export function compareProject(market: Market, area: string, units: { bedrooms: number | null; price: number | null; sizeSqft: number | null }[]): { community: string; lines: ProjectLine[] } | null {
  const slug = findCommunity(market.rows, area);
  if (!slug) return null;
  const lines: ProjectLine[] = [];
  for (const row of market.rows.filter((r) => r.slug === slug && r.psf && r.sales >= MIN_SALES).sort((a, b) => a.beds - b.beds)) {
    const homes = units.filter((u) => u.bedrooms === row.beds && u.price && u.sizeSqft) as { price: number; sizeSqft: number }[];
    if (!homes.length) continue;
    const psf = homes.map((u) => u.price / u.sizeSqft).sort((a, b) => a - b);
    lines.push({
      beds: row.beds, from: Math.min(...homes.map((u) => u.price)), psf: Math.round(psf[Math.floor((psf.length - 1) / 2)]),
      typicalPsf: row.psf!, rent: row.rents >= MIN_RENTS ? row.rent : null,
    });
  }
  const community = market.rows.find((r) => r.slug === slug)!.community;
  return lines.length ? { community, lines } : null;
}

export const bedsName = (n: number) => (n === 0 ? "Studio" : `${n} bedroom`);
