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
    "Orqad AI CRM is the AI-powered real estate CRM for Dubai and the UAE: Bayut, Property Finder, Dubizzle, Meta and WhatsApp leads in one pipeline, a WhatsApp and Instagram AI inbox, email campaigns and SEO tools. You approve, and you close.",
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
