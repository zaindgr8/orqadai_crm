import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site";

/**
 * Search engines may read the public pages (home, sign-up, privacy). Everything behind
 * sign-in, the API and unsubscribe links stay out of search. Brochure links (/b/) stay crawlable so
 * WhatsApp and LinkedIn can show their preview; the pages themselves say noindex.
 */
export default function robots(): MetadataRoute.Robots {
  const url = siteUrl();
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/signup", "/login", "/privacy"],
        disallow: [
          "/api/",
          "/admin",
          "/dashboard",
          "/leads",
          "/deals",
          "/tasks",
          "/calendar",
          "/listings",
          "/offplan",
          "/projects",
          "/reports",
          "/assistant",
          "/team",
          "/integrations",
          "/settings",
          "/start",
          "/engage",
          "/email",
          "/seo",
          "/pending",
          "/thanks",
          "/u/",
          "/feeds/",
        ],
      },
    ],
    sitemap: `${url}/sitemap.xml`,
    host: url,
  };
}
