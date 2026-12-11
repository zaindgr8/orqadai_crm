import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { after } from "next/server";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { getCurrentUser } from "@/server/auth";
import { brochureByCode, isPreviewBot, readBrochure, recordBrochureView } from "@/server/brochure";
import {
  areaName,
  bedsLabel,
  getReellyKey,
  handoverLabel,
  projectGallery,
  reellyDeveloper,
  reellyProject,
} from "@/server/reelly";
import { getBrand, remoteLogoTone } from "@/server/brand";
import { getMarket } from "@/server/market";
import QRCode from "qrcode";
import { BrochureView } from "./brochure-view";
import { brochureMoney as money } from "./money";
import { PrintButton } from "./print-button";

/**
 * The client-facing brochure. No login: a short code from the brochures table (tracked), or a
 * signed token (the builder's live preview, never tracked). It stops working if the agent is
 * deactivated or the company loses access.
 */
async function load(param: string) {
  const saved = param.includes(".") ? null : await brochureByCode(param);
  const b = saved?.b ?? (param.includes(".") ? readBrochure(param) : null);
  if (!b) return null;
  const [row] = await db
    .select({ user: schema.users, org: schema.organizations })
    .from(schema.users)
    .innerJoin(schema.organizations, eq(schema.organizations.id, schema.users.orgId))
    .where(and(eq(schema.users.id, b.u), eq(schema.users.orgId, b.o), eq(schema.users.isActive, true)))
    .limit(1);
  if (!row || row.org.status !== "active") return null;
  const conn = await getReellyKey(b.o);
  if (!conn) return null;
  try {
    const p = await reellyProject(conn.key, b.p);
    return { b, p, key: conn.key, user: row.user, org: row.org, saved: saved?.row ?? null };
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }: PageProps<"/b/[token]">): Promise<Metadata> {
  const data = await load((await params).token);
  if (!data) return { title: "Brochure", robots: { index: false } };
  const { b, p } = data;
  const title = b.t || `${p.name} · ${areaName(p)}`;
  const description = [p.min_price ? `From ${money(p.min_price, b.c)}` : null, bedsLabel(p.min_bedrooms, p.max_bedrooms), `Handover ${handoverLabel(p)}`, `Shared by ${b.n}`]
    .filter(Boolean)
    .join(" · ");
  const image = projectGallery(p)[b.i ?? 0];
  return {
    title: { absolute: title },
    description,
    robots: { index: false, follow: false },
    openGraph: { title, description, images: image ? [image] : undefined, type: "website" },
  };
}

export default async function BrochurePage({ params, searchParams }: PageProps<"/b/[token]">) {
  const data = await load((await params).token);
  if (!data) notFound();
  const { b, p, user, org, saved } = data;
  const sp = await searchParams;
  const preview = sp.preview === "1";

  // Count real client opens: not link-preview bots, not the agent's own company checking it.
  if (saved && !preview) {
    const ua = (await headers()).get("user-agent") ?? "";
    const viewer = await getCurrentUser();
    if (!isPreviewBot(ua) && viewer?.org.id !== saved.orgId) after(() => recordBrochureView(saved, ua));
  }

  const digits = b.ph?.replace(/\D/g, "");
  const wa = digits ? `https://wa.me/${digits}?text=${encodeURIComponent(`Hi ${b.n.split(" ")[0]}, I saw the brochure for ${p.name} and would like to know more.`)}` : null;
  const [brand, developer, qr, market] = await Promise.all([
    getBrand(org.id, user.id),
    reellyDeveloper(data.key, p.developer),
    wa ? QRCode.toString(wa, { type: "svg", margin: 2 }) : null,
    b.s.includes("v") ? getMarket() : null,
  ]);
  const developerTone = developer?.logo ? await remoteLogoTone(developer.logo) : null;

  return (
    <>
      {!preview && (
        <div className="bx-noprint fixed right-4 top-4 z-10 hidden gap-2 sm:flex">
          {wa && <a href={wa} target="_blank" rel="noreferrer" className="btn h-9 bg-[#1f9d55] text-white shadow-lg">WhatsApp {b.n.split(" ")[0]}</a>}
          <PrintButton auto={sp.print === "1"} />
        </div>
      )}
      <BrochureView b={b} p={p} org={org.name} brn={user.brokerCardNo} brand={brand} developer={developer} developerTone={developerTone} qr={qr} market={market} />
      {!preview && wa && (
        <div className="bx-noprint sticky inset-x-0 bottom-0 z-10 border-t border-line bg-white/95 p-3 backdrop-blur sm:hidden">
          <a href={wa} target="_blank" rel="noreferrer" className="btn h-11 w-full bg-[#1f9d55] text-white">WhatsApp {b.n.split(" ")[0]}</a>
        </div>
      )}
    </>
  );
}
