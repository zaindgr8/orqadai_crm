import Link from "next/link";
import { bedsName, type MarketCheck } from "@/lib/market";
import { formatMoney } from "@/lib/labels";

const aed = (n: number) => `AED ${n.toLocaleString("en-US")}`;
const day = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

const WHY = {
  area: "We don't have Land Department figures under this area's name. Use the community's usual name, like Dubai Marina or JVC.",
  type: "The figures don't separate this type of property in this community, so a comparison could mislead.",
  few: "Too few homes like this were registered here in the last 12 months to compare fairly.",
};

export const CHECK_STYLE = {
  in_line: "bg-mint-soft text-brand-dark",
  above: "bg-coral-soft text-coral-dark",
  below: "bg-sand text-ink",
  far: "bg-coral-soft text-coral-dark",
};
export const checkLabel = (c: MarketCheck & { ok: true }) =>
  c.verdict === "in_line" ? "In line with the area" : `${Math.abs(c.percent)}% ${c.percent > 0 ? "above" : "below"} typical`;

/** Asking price against registered prices in the same community, for the agent. */
export function MarketCheckCard({ check: c, through, size }: { check: MarketCheck; through: string; size: number | null }) {
  return (
    <section className="card p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-bold">{c.ok && c.basis === "rent" ? "Fair rent check" : "Fair price check"}</h2>
        {c.ok && <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${CHECK_STYLE[c.verdict]}`}>{checkLabel(c)}</span>}
      </div>
      {!c.ok ? (
        <p className="mt-2 text-sm text-slate-600">{c.reason === "missing" ? `Add ${c.need} to compare this with registered prices.` : WHY[c.reason]}</p>
      ) : (
        <>
          <dl className="mt-4 grid grid-cols-2 gap-4 text-sm sm:grid-cols-3">
            <Fact k={c.basis === "psf" ? "Asking, per sq ft" : c.basis === "rent" ? "Asking rent" : "Asking price"} v={aed(c.asking)} />
            <Fact k={c.basis === "psf" ? "Typical, per sq ft" : c.basis === "rent" ? "Typical rent" : "Typical price"} v={aed(c.typical)} />
            {c.basis === "psf" && size ? <Fact k="This size at that rate" v={formatMoney(c.typicalTotal)} /> : null}
            {c.rent ? <Fact k="Typical yearly rent" v={aed(c.rent)} /> : null}
          </dl>
          <p className="mt-4 text-sm text-slate-600">
            {c.verdict === "far"
              ? "That's a very large gap. Check the price, size and bedrooms are right, or the home may be too unusual to compare."
              : c.verdict === "above"
                ? "Clients may push back. A better view, floor, finish or plot can explain it."
                : c.verdict === "below"
                  ? "It may go quickly, or there may be room to ask for more."
                  : "This should be easy to defend."}
            {c.basis === "price" && " Add the size for a closer comparison."}
          </p>
          <p className="mt-2 text-xs text-slate-500">
            {bedsName(c.beds)} homes in {c.community}: {c.deals.toLocaleString("en-US")} {c.basis === "rent" ? "tenancy contracts" : "registered sales"} over 12 months, {c.basis === "rent" ? "renewals included, so new lets often ask more" : "off-plan and ready together"}. A guide, not a valuation.
          </p>
        </>
      )}
      <p className="mt-3 border-t border-line pt-3 text-[11px] text-slate-400">
        Based on Dubai Land Department records to {day(through)}, summarised by <a href="https://datadubai.ae" target="_blank" rel="noreferrer" className="underline">Data Dubai</a>. <Link href="/market-data" className="underline">About these figures</Link>
      </p>
    </section>
  );
}

function Fact({ k, v }: { k: string; v: string }) {
  return <div><dt className="text-xs text-slate-500">{k}</dt><dd className="font-semibold tabular-nums">{v}</dd></div>;
}
