import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";

/**
 * Agent-branded brochures are shared as signed links: everything the agent chose (contact
 * details, note, sections) travels inside the link, signed so nobody can alter it or point
 * it at another company. No table needed, and each link keeps working while the agent is active.
 */
export const SECTIONS = {
  g: "Photo gallery",
  k: "Key facts and prices",
  p: "Payment plan",
  u: "Unit types and prices",
  l: "Location and nearby",
  a: "About the project",
} as const;
export type SectionKey = keyof typeof SECTIONS;

export type Brochure = {
  /** org id */ o: string;
  /** agent user id */ u: string;
  /** Reelly project id */ p: number;
  /** agent name as shown */ n: string;
  /** agent phone */ ph?: string;
  /** agent email */ e?: string;
  /** client the brochure is prepared for */ f?: string;
  /** headline */ t?: string;
  /** personal note */ m?: string;
  /** currency */ c: "AED" | "USD";
  /** sections, as a string of SectionKey letters */ s: string;
  /** cover photo index in the gallery */ i?: number;
  /** issued at, seconds */ at: number;
};

function key() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error("SESSION_SECRET must be set (32+ chars)");
  return createHash("sha256").update(`propmate:brochure:${s}`).digest();
}

function sign(body: string) {
  return createHmac("sha256", key()).update(body).digest("base64url").slice(0, 22);
}

export function signBrochure(b: Brochure) {
  const body = Buffer.from(JSON.stringify(b)).toString("base64url");
  return `${body}.${sign(body)}`;
}

export function readBrochure(token: string): Brochure | null {
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const want = Buffer.from(sign(body));
  const got = Buffer.from(sig);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  try {
    const b = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as Brochure;
    return typeof b.o === "string" && typeof b.u === "string" && Number.isInteger(b.p) ? b : null;
  } catch {
    return null;
  }
}

export const USD_PEG = 3.6725;
