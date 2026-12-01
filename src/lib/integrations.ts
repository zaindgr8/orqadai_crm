/**
 * Connectors and modules shown on /integrations. "live" ones work today; "soon" ones show
 * Coming soon with a Request activation button that reaches Devmate in /admin.
 */
export type IntegrationStatus = "live" | "partial" | "soon";

export type Integration = {
  key: string;
  name: string;
  group: "Lead sources" | "Portals and listings" | "Calling and messaging" | "Inventory" | "Apps and AI";
  status: IntegrationStatus;
  summary: string;
  /** What works today while the native version is being built. */
  today?: string;
  /** In-app link for live features, or the "works today" setup for partial ones. */
  href?: string;
  /** Direct-connection screen (shown as "Connect") for portals waiting on partner approval. */
  connect?: string;
};

export const INTEGRATIONS: Integration[] = [
  { key: "lead_api", name: "PropMate API", group: "Lead sources", status: "live", summary: "One key to add leads from any website, Zapier, Make or n8n, and to read or change leads, tasks, listings, projects and reports from your own systems.", href: "/settings#api" },
  { key: "lead_email", name: "Lead email address", group: "Lead sources", status: "live", summary: "Your company's own address. Send or forward Property Finder, Bayut, Dubizzle or any enquiry email to it and each one becomes a lead. No Zapier.", href: "/integrations/lead-email" },
  { key: "webhooks", name: "Webhooks", group: "Lead sources", status: "live", summary: "A web address per source for website forms, landing pages, Make, n8n or Zapier. Any common field names work.", href: "/integrations/webhooks" },
  { key: "pf_leads", name: "Property Finder leads", group: "Lead sources", status: "partial", summary: "Every Property Finder enquiry in PropMate with the listing reference. Direct connection is waiting on Property Finder's partner approval.", today: "Works now through your lead email address.", href: "/integrations/lead-email?portal=pf", connect: "/integrations/connect/property-finder" },
  { key: "bayut_leads", name: "Bayut leads", group: "Lead sources", status: "partial", summary: "Bayut enquiries matched to the right listing and agent. Direct connection (with call and WhatsApp leads) is waiting on approval.", today: "Works now through your lead email address.", href: "/integrations/lead-email?portal=bayut", connect: "/integrations/connect/bayut-dubizzle" },
  { key: "dubizzle_leads", name: "Dubizzle leads", group: "Lead sources", status: "partial", summary: "Dubizzle property enquiries straight into PropMate. Direct connection is waiting on approval.", today: "Works now through your lead email address.", href: "/integrations/lead-email?portal=dubizzle", connect: "/integrations/connect/bayut-dubizzle" },
  { key: "google_leads", name: "Google Ads lead forms", group: "Lead sources", status: "live", summary: "Paste a URL and key into your Google Ads lead form. Leads arrive instantly with the campaign.", href: "/integrations/google-ads" },
  { key: "meta_leads", name: "Meta Lead Ads", group: "Lead sources", status: "soon", summary: "Connect your Facebook Page and lead form submissions arrive instantly, tagged with the campaign. Waiting on Meta's app approval.", today: "Use a webhook with Zapier's or Make's Facebook Lead Ads trigger.", connect: "/integrations/connect/meta" },
  { key: "portal_publishing", name: "Publish listings to portals", group: "Portals and listings", status: "soon", summary: "Publish and update listings on Property Finder, Bayut and Dubizzle from PropMate with one XML feed." },
  { key: "microsites", name: "Property microsites", group: "Portals and listings", status: "soon", summary: "A branded page for each listing or project with photos, floor plans and location, ready to share on WhatsApp.", today: "Use the WhatsApp share text on each listing." },
  { key: "cloud_calling", name: "Cloud calling and call recording", group: "Calling and messaging", status: "soon", summary: "Call leads from PropMate with a UAE number, record calls and log them automatically.", today: "The Call button opens your phone's dialer. Log the call on the lead afterwards." },
  { key: "whatsapp_api", name: "WhatsApp Business inbox", group: "Calling and messaging", status: "soon", summary: "One shared WhatsApp inbox for the team using the official API, with templates and auto-replies.", today: "The WhatsApp button opens a chat from your own WhatsApp." },
  { key: "bulk_messaging", name: "Bulk SMS, email and WhatsApp", group: "Calling and messaging", status: "soon", summary: "Send a new launch or price drop to a filtered list of leads in one go." },
  { key: "reelly", name: "Reelly off-plan catalogue", group: "Inventory", status: "soon", summary: "Import developer projects, units, prices and payment plans from Reelly in one click.", today: "Add projects and units by hand in Projects." },
  { key: "mobile_app", name: "Mobile app (iOS and Android)", group: "Apps and AI", status: "soon", summary: "A PropMate app with push notifications for new leads.", today: "PropMate works in your phone's browser, including check-in." },
  { key: "ai_assistant", name: "AI assistant in PropMate", group: "Apps and AI", status: "live", summary: "Chat with PropMate using your own Claude, ChatGPT, Gemini or Muse Spark key. It answers questions and does the work.", href: "/assistant" },
  { key: "mcp", name: "Claude, Cursor and Meta Muse connector", group: "Apps and AI", status: "live", summary: "Connect outside AI assistants to PropMate with a personal token.", href: "/settings#ai-connector" },
];

export const INTEGRATION_GROUPS = ["Lead sources", "Portals and listings", "Calling and messaging", "Inventory", "Apps and AI"] as const;

export function integrationName(key: string) {
  return key === "support" ? "General support" : (INTEGRATIONS.find((i) => i.key === key)?.name ?? key);
}
