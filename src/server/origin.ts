import "server-only";
import { headers } from "next/headers";

/** This site's public address, e.g. https://propmate.devmatesolutions.com */
export async function siteOrigin() {
  const h = await headers();
  return `${h.get("x-forwarded-proto") ?? "http"}://${h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000"}`;
}
