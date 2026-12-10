import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site";

/** The public pages, for Google Search Console and other search engines. */
export default function sitemap(): MetadataRoute.Sitemap {
  const url = siteUrl();
  const updated = new Date("2026-12-08");
  return [
    { url: `${url}/`, lastModified: updated, changeFrequency: "weekly", priority: 1 },
    { url: `${url}/signup`, lastModified: updated, changeFrequency: "monthly", priority: 0.8 },
    { url: `${url}/login`, lastModified: updated, changeFrequency: "yearly", priority: 0.3 },
    { url: `${url}/privacy`, lastModified: updated, changeFrequency: "yearly", priority: 0.3 },
    { url: `${url}/terms`, lastModified: updated, changeFrequency: "yearly", priority: 0.3 },
    { url: `${url}/data-deletion`, lastModified: updated, changeFrequency: "yearly", priority: 0.3 },
  ];
}
