import "server-only";
import sharp from "sharp";
import { and, eq, isNull } from "drizzle-orm";
import { db, schema } from "./db";
import { isDesign, isHex, type BrochureDesign } from "@/lib/brochure-design";

/** A company's logo, colour and brochure design, and each person's photo. */
export type LogoTone = "light" | "dark" | "solid" | null;
export type AgentProfile = Pick<typeof schema.agentProfiles.$inferSelect, "title" | "bio" | "languages" | "areas" | "years">;
export type Brand = { profile: AgentProfile | null; logo: { url: string; tone: LogoTone } | null; photo: string | null; accent: string | null; design: BrochureDesign | null; ready: boolean };

const I = schema.brandImages;
const url = (id: string) => `/api/brand/${id}`;

export async function getBrand(orgId: string, userId: string): Promise<Brand> {
  try {
    const cols = { id: I.id, tone: I.tone };
    const P = schema.agentProfiles;
    const [[logo], [photo], [style], [profile]] = await Promise.all([
      db.select(cols).from(I).where(and(eq(I.orgId, orgId), isNull(I.userId))).limit(1),
      db.select(cols).from(I).where(and(eq(I.orgId, orgId), eq(I.userId, userId))).limit(1),
      db.select().from(schema.brandSettings).where(eq(schema.brandSettings.orgId, orgId)).limit(1),
      db.select({ title: P.title, bio: P.bio, languages: P.languages, areas: P.areas, years: P.years }).from(P).where(eq(P.userId, userId)).limit(1),
    ]);
    return {
      profile: profile ?? null,
      logo: logo ? { url: url(logo.id), tone: logo.tone as LogoTone } : null,
      photo: photo ? url(photo.id) : null,
      accent: isHex(style?.accent) ? style.accent : null,
      design: isDesign(style?.design) ? style.design : null,
      ready: true,
    };
  } catch (e) {
    // Before migration 0017 has run there is nothing to show yet.
    if ((e as { cause?: { code?: string } }).cause?.code === "42P01") return { profile: null, logo: null, photo: null, accent: null, design: null, ready: false };
    throw e;
  }
}

/** Is a logo see-through and light, see-through and dark, or a solid block? */
export async function logoTone(buf: Buffer): Promise<LogoTone> {
  const { data } = await sharp(buf, { limitInputPixels: 40_000_000 }).resize(64, 64, { fit: "inside" }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let solid = 0, lum = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue;
    solid++;
    lum += (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255;
  }
  if (!solid) return null;
  if (solid / (data.length / 4) > 0.95) return "solid";
  const avg = lum / solid;
  return avg > 0.72 ? "light" : avg < 0.4 ? "dark" : null;
}

/** The same for a logo on the web, remembered while this server runs. */
const tones = new Map<string, Promise<LogoTone>>();
export function remoteLogoTone(src: string): Promise<LogoTone> {
  if (!src.startsWith("https://reelly-backend.s3.amazonaws.com/")) return Promise.resolve(null);
  let t = tones.get(src);
  if (!t) {
    t = fetch(src, { signal: AbortSignal.timeout(6_000), redirect: "error" })
      .then(async (r) => (r.ok ? logoTone(Buffer.from(await r.arrayBuffer())) : null))
      .catch(() => null);
    tones.set(src, t);
  }
  return t;
}

/** Re-encode an upload (which also strips anything hidden in it) and make it the current one. */
export async function saveBrandImage(orgId: string, userId: string | null, file: Buffer) {
  const img = sharp(file, { limitInputPixels: 40_000_000 }).rotate();
  let data: Buffer;
  let mime: string;
  if (userId) {
    data = await img.resize(800, 960, { fit: "cover", position: "attention" }).flatten({ background: "#ffffff" }).jpeg({ quality: 86 }).toBuffer();
    mime = "image/jpeg";
  } else {
    const trimmed = await img.clone().trim().toBuffer().catch(() => file);
    data = await sharp(trimmed).resize(900, 500, { fit: "inside", withoutEnlargement: true }).png({ compressionLevel: 9 }).toBuffer();
    mime = "image/png";
  }
  const tone = userId ? null : await logoTone(data);
  await db.transaction(async (tx) => {
    await tx.delete(I).where(and(eq(I.orgId, orgId), userId ? eq(I.userId, userId) : isNull(I.userId)));
    await tx.insert(I).values({ orgId, userId, mime, tone, data });
  });
}

export async function removeBrandImage(orgId: string, userId: string | null) {
  await db.delete(I).where(and(eq(I.orgId, orgId), userId ? eq(I.userId, userId) : isNull(I.userId)));
}
