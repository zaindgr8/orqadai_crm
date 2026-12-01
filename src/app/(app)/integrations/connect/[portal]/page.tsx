import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { requireUser } from "@/server/auth";
import { PageHeader } from "@/components/ui";
import { RequestActivation } from "@/components/request-activation";

export const metadata: Metadata = { title: "Connect" };

const PORTALS = {
  "property-finder": {
    name: "Property Finder",
    feature: "pf_leads",
    gives: ["Every lead the moment it arrives, with the listing and agent", "Lead status kept in sync", "Publish and update listings on Property Finder from PropMate"],
    signIn: "your Property Finder advertiser account",
    today: { href: "/integrations/lead-email?portal=pf", label: "Use your lead email address" },
  },
  "bayut-dubizzle": {
    name: "Bayut and Dubizzle",
    feature: "bayut_leads",
    gives: ["Email, call and WhatsApp leads from both portals", "One sign-in covers Bayut and Dubizzle", "Publish listings to both from PropMate"],
    signIn: "your Bayut / Dubizzle account",
    today: { href: "/integrations/lead-email?portal=bayut", label: "Use your lead email address" },
  },
  meta: {
    name: "Facebook and Instagram lead ads",
    feature: "meta_leads",
    gives: ["Lead form submissions arrive instantly", "Tagged with the campaign and form", "No Zapier account needed"],
    signIn: "Facebook, then pick your Page",
    today: { href: "/integrations/webhooks", label: "Use a webhook with Zapier or Make" },
  },
} as const;

export default async function ConnectPage({ params }: PageProps<"/integrations/connect/[portal]">) {
  const session = await requireUser();
  const p = PORTALS[(await params).portal as keyof typeof PORTALS];
  if (!p) notFound();
  const [open] = await db
    .select({ id: schema.supportRequests.id })
    .from(schema.supportRequests)
    .where(and(eq(schema.supportRequests.orgId, session.org.id), eq(schema.supportRequests.feature, p.feature), eq(schema.supportRequests.status, "open")))
    .limit(1);

  return (
    <>
      <Link href="/integrations" className="text-sm text-slate-500 hover:text-brand">← Integrations</Link>
      <PageHeader title={`Connect ${p.name}`} subtitle="One click, then sign in. No setup from Devmate." />
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card p-5">
          <p className="eyebrow">Direct connection</p>
          <h2 className="mt-1 font-semibold">What you&apos;ll get</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
            {p.gives.map((g) => (
              <li key={g}>{g}</li>
            ))}
          </ul>
          <p className="mt-3 text-sm text-slate-500">You&apos;ll press Connect and sign in with {p.signIn}. That&apos;s it.</p>
          <button type="button" disabled className="btn-primary mt-4 h-10 cursor-not-allowed px-4 text-sm opacity-50">Connect {p.name}</button>
          <p className="mt-2 text-xs text-slate-500">Waiting for {p.name}&apos;s partner approval for PropMate. Ask to be told the moment it&apos;s ready:</p>
          <div className="mt-2">
            <RequestActivation feature={p.feature} requested={!!open} label="Tell me when it's ready" />
          </div>
        </section>
        <section className="card p-5">
          <p className="eyebrow">Works today</p>
          <h2 className="mt-1 font-semibold">Start receiving leads now</h2>
          <p className="mt-2 text-sm text-slate-500">
            You don&apos;t have to wait. Set this up in a few minutes and switch to the direct connection later; nothing is lost.
          </p>
          <Link href={p.today.href} className="btn-secondary mt-4 h-10 px-4 text-sm">{p.today.label} →</Link>
        </section>
      </div>
    </>
  );
}
