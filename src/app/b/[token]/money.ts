import { USD_PEG } from "@/server/brochure";
import { formatMoney } from "@/lib/labels";

/** A price in the brochure's currency, short (AED 1.68M). */
export function brochureMoney(aed: number, c: "AED" | "USD") {
  return c === "USD" ? formatMoney(Math.round(aed / USD_PEG), "USD") : formatMoney(aed, "AED");
}

/** A price in full (AED 167,750), for the payment example. */
export function fullMoney(aed: number, c: "AED" | "USD") {
  return `${c} ${Math.round(c === "USD" ? aed / USD_PEG : aed).toLocaleString("en-US")}`;
}
