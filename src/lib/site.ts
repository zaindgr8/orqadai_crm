/**
 * The public website's address, for canonical links, the sitemap and share cards.
 * APP_URL or PUBLIC_BASE_URL when set; on Vercel, the production domain it provides.
 */
export function siteUrl() {
  const raw =
    process.env.APP_URL ||
    process.env.PUBLIC_BASE_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "") ||
    "http://localhost:3000";
  return raw.replace(/\/$/, "");
}

export const SITE = {
  name: "Orqad AI CRM",
  tagline: "Where Business Meets Intelligence.",
  title: "Orqad AI CRM · AI Real Estate CRM for Dubai and the UAE",
  description:
    "The AI real estate CRM for Dubai and the UAE. Engage answers customers on WhatsApp, Instagram and the phone; the CRM turns every lead into a deal.",
  keywords: [
    "real estate CRM Dubai",
    "real estate CRM UAE",
    "AI CRM for real estate",
    "property CRM Dubai",
    "Bayut CRM integration",
    "Property Finder CRM integration",
    "Dubizzle leads CRM",
    "WhatsApp CRM for real estate",
    "lead management for brokers",
    "RERA broker CRM",
    "off-plan sales CRM",
  ],
} as const;
