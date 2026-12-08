import { after } from "next/server";
import { requireUser } from "@/server/auth";
import { orgHasProduct } from "@/server/products";
import { runRankChecks } from "@/server/seo/rank";

// SEO searches can take up to a minute (site audits, speed tests, AI visibility).
export const maxDuration = 60;

/** Orqad AI SEO: for companies the admin has given SEO. */
export default async function SeoLayout({ children }: { children: React.ReactNode }) {
  const { user, org } = await requireUser();
  if (!orgHasProduct(org, "seo") && !user.isPlatformAdmin) {
    return (
      <div className="card mx-auto mt-10 max-w-lg p-8 text-center">
        <p className="eyebrow">Orqad AI SEO</p>
        <h1 className="mt-2 font-display text-2xl font-bold">Get found on Google and in AI answers</h1>
        <p className="mt-3 text-slate">SEO isn&apos;t switched on for your company yet. Ask the Orqad AI team.</p>
      </div>
    );
  }
  // Weekly rank checks happen while people use SEO (at most every 10 minutes, after the page is sent).
  after(() => runRankChecks(org.id).catch((e) => console.error("seo rank checks", e)));
  return children;
}
