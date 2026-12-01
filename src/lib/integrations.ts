/**
 * Connectors and modules shown on /integrations. "live" ones work today; "soon" ones show
 * Coming soon with a Request activation button that reaches Devmate in /admin.
 */
export type IntegrationStatus = "live" | "soon";

export type Integration = {
  key: string;
  name: string;
  group: "Lead sources" | "Portals and listings" | "Calling and messaging" | "Inventory" | "Apps and AI";
  status: IntegrationStatus;
  summary: string;
  /** What works today while the native version is being built. */
  today?: string;
  /** In-app link for live features. */
  href?: string;
};

export const INTEGRATIONS: Integration[] = [
  { key: "lead_api", name: "Lead API", group: "Lead sources", status: "live", summary: "Send leads from any website form, landing page, Zapier, Make or n8n. Duplicates are merged and each lead is scored and assigned.", href: "/settings#lead-api" },
  { key: "pf_leads", name: "Property Finder leads", group: "Lead sources", status: "soon", summary: "Leads from your Property Finder listings arrive in PropMate the moment they come in, with the listing reference.", today: "Forward Property Finder lead emails to Zapier or Make and post them to the Lead API." },
  { key: "bayut_leads", name: "Bayut leads", group: "Lead sources", status: "soon", summary: "Calls, WhatsApp and email leads from Bayut, matched to the right listing and agent.", today: "Forward Bayut lead emails through Zapier or Make to the Lead API." },
  { key: "dubizzle_leads", name: "Dubizzle leads", group: "Lead sources", status: "soon", summary: "Dubizzle property leads straight into PropMate.", today: "Forward Dubizzle lead emails through Zapier or Make to the Lead API." },
  { key: "meta_leads", name: "Meta Lead Ads", group: "Lead sources", status: "soon", summary: "Facebook and Instagram lead form submissions arrive instantly, tagged with the campaign.", today: "Use Zapier's Facebook Lead Ads trigger with the Lead API." },
  { key: "google_leads", name: "Google Ads lead forms", group: "Lead sources", status: "soon", summary: "Google Ads lead form extensions sent to PropMate with the campaign name.", today: "Use the lead form webhook in Google Ads pointed at Zapier, then the Lead API." },
  { key: "gmail_leads", name: "Gmail lead capture", group: "Lead sources", status: "soon", summary: "PropMate reads portal enquiry emails in a shared inbox and creates leads automatically." },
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
