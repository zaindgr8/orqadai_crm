/**
 * The Orqad AI ecosystem: one sign-in, separate products. The admin decides which products
 * each company gets (organizations.products); people switch between them in the sidebar.
 * A `hidden` product is out of sight for everyone, whatever the company has; its data stays.
 */
export const PRODUCTS = {
  crm: { label: "CRM", home: "/dashboard", description: "Leads, deals, listings, team and reports" },
  engage: { label: "Engage", home: "/engage", description: "WhatsApp and Instagram inbox, AI agent and AI voice calls" },
  email: { label: "Email", home: "/email", description: "Email campaigns from your own mailbox, written with AI, sent only with your OK", hidden: true },
  seo: { label: "SEO", home: "/seo", description: "Keyword research, Google rankings, competitors, backlinks, site audit and AI visibility", hidden: true },
} as const;

export type ProductKey = keyof typeof PRODUCTS;
export const LIVE_PRODUCTS = (Object.keys(PRODUCTS) as ProductKey[]).filter((k) => !("soon" in PRODUCTS[k]) && !("hidden" in PRODUCTS[k]));

export function orgHasProduct(org: { products?: string[] | null }, p: ProductKey) {
  return !("hidden" in PRODUCTS[p]) && (org.products ?? ["crm"]).includes(p);
}

/** Products this company has, in display order. */
export function orgProducts(org: { products?: string[] | null }): ProductKey[] {
  return LIVE_PRODUCTS.filter((p) => orgHasProduct(org, p));
}
