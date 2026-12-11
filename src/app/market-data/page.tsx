import type { Metadata } from "next";
import { getMarket } from "@/server/market";

export const metadata: Metadata = { title: "About our price and rent figures", robots: { index: false } };
export const revalidate = 86400;

export default async function MarketDataPage() {
  const { through } = await getMarket();
  return (
    <main className="mx-auto max-w-2xl px-5 py-14">
      <p className="eyebrow">Orqad AI CRM</p>
      <h1 className="mt-2 text-3xl font-bold">About our price and rent figures</h1>
      <div className="mt-6 space-y-4 text-slate-700">
        <p>Our fair price and rent checks compare a home with registered sales and tenancy contracts for the same community and number of bedrooms over the last 12 months.</p>
        <p>&ldquo;Typical&rdquo; is the median: half the homes cost more and half less. Sales cover both off-plan and ready homes. Rents include renewals, which are often lower than what a new tenant is asked. The figures can&apos;t see a home&apos;s view, floor, finish or plot.</p>
        <p>Treat them as a guide. They are not a valuation or investment advice, and past prices don&apos;t predict future ones.</p>
        <h2 className="pt-4 text-lg font-bold text-ink">Source</h2>
        <p>
          <a href="https://datadubai.ae" className="underline">Data Dubai (datadubai.ae)</a>, Continental Club Property, based on Dubai Land Department open data, data through {through}. Used under{" "}
          <a href="https://creativecommons.org/licenses/by/4.0/" className="underline">CC BY 4.0</a>. We grouped and rounded the figures and compare them with individual homes ourselves.
        </p>
        <p>Neither Dubai Land Department nor Data Dubai has endorsed Orqad AI or any property shown with these figures.</p>
      </div>
    </main>
  );
}
