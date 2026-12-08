import "server-only";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

/**
 * Orqad AI's own site audit: reads up to 25 pages of a website the way Google's crawler
 * would and lists what to fix. It costs nothing (no data provider), and only ever fetches
 * public web addresses.
 */

export type Severity = "error" | "warning" | "notice";
export type Issue = { code: string; severity: Severity; title: string; fix: string; pages: string[] };
export type PageResult = {
  url: string;
  status: number;
  ms: number;
  title: string | null;
  description: string | null;
  h1: number;
  words: number;
  canonical: string | null;
  noindex: boolean;
  imagesNoAlt: number;
  kb: number;
};
export type AuditResult = {
  domain: string;
  startUrl: string;
  score: number;
  pages: PageResult[];
  issues: Issue[];
  site: { https: boolean; robots: boolean; sitemap: boolean };
};

const MAX_PAGES = 25;
const UA = "Mozilla/5.0 (compatible; OrqadAI-SiteAudit/1.0; +https://orqad.ai)";

// ---------- Only public addresses ----------

function privateIp(ip: string): boolean {
  if (isIP(ip) === 6) {
    const s = ip.toLowerCase();
    if (s === "::1" || s === "::" || s.startsWith("fc") || s.startsWith("fd") || s.startsWith("fe80")) return true;
    const v4 = s.match(/::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    return v4 ? privateIp(v4[1]) : false;
  }
  const [a, b] = ip.split(".").map(Number);
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
}

export async function publicUrl(raw: string): Promise<URL | null> {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  if (!/^https?:$/.test(u.protocol) || u.username || u.password) return null;
  if (u.port && !["80", "443"].includes(u.port)) return null;
  const host = u.hostname.replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) return null;
  try {
    const addrs = isIP(host) ? [{ address: host }] : await lookup(host, { all: true });
    if (!addrs.length || addrs.some((a) => privateIp(a.address))) return null;
  } catch {
    return null;
  }
  return u;
}

/** Fetch a public page, following up to 4 redirects and checking each hop. */
async function get(raw: string, timeoutMs = 10_000): Promise<{ url: string; status: number; html: string; ms: number; type: string } | null> {
  let current = raw;
  const t0 = Date.now();
  for (let hop = 0; hop < 5; hop++) {
    const u = await publicUrl(current);
    if (!u) return null;
    let res: Response;
    try {
      res = await fetch(u, { redirect: "manual", headers: { "User-Agent": UA, Accept: "text/html,*/*" }, signal: AbortSignal.timeout(timeoutMs), cache: "no-store" });
    } catch {
      return { url: current, status: 0, html: "", ms: Date.now() - t0, type: "" };
    }
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      current = new URL(res.headers.get("location")!, u).toString();
      continue;
    }
    const type = res.headers.get("content-type") ?? "";
    // Read at most 2 MB of HTML.
    const html = type.includes("html") || type.includes("xml") || type.includes("text") ? (await res.text()).slice(0, 2_000_000) : "";
    return { url: current, status: res.status, html, ms: Date.now() - t0, type };
  }
  return null;
}

// ---------- Reading a page ----------

const decode = (s: string) =>
  s
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();

function attr(tag: string, name: string) {
  const m = tag.match(new RegExp(`${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, "i"));
  return m ? decode(m[2] ?? m[3] ?? m[4] ?? "") : null;
}

function meta(html: string, name: string) {
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    if ((attr(tag, "name") ?? attr(tag, "property"))?.toLowerCase() === name) return attr(tag, "content");
  }
  return null;
}

export function readPage(html: string, url: string, status: number, ms: number) {
  const head = html.slice(0, 200_000);
  const title = head.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1];
  const canonicalTag = (head.match(/<link\b[^>]*>/gi) ?? []).find((t) => attr(t, "rel")?.toLowerCase() === "canonical");
  const body = html
    .replace(/<head\b[\s\S]*?<\/head>/i, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ");
  const text = decode(body.replace(/<[^>]+>/g, " "));
  const images = body.match(/<img\b[^>]*>/gi) ?? [];
  const robots = meta(head, "robots") ?? "";
  const page: PageResult = {
    url,
    status,
    ms,
    title: title ? decode(title) : null,
    description: meta(head, "description"),
    h1: (body.match(/<h1\b/gi) ?? []).length,
    words: text ? text.split(" ").length : 0,
    canonical: canonicalTag ? attr(canonicalTag, "href") : null,
    noindex: /noindex/i.test(robots),
    imagesNoAlt: images.filter((t) => !(attr(t, "alt") ?? "").trim()).length,
    kb: Math.round(Buffer.byteLength(html) / 1024),
  };
  const links = (body.match(/<a\b[^>]*>/gi) ?? [])
    .map((t) => attr(t, "href"))
    .filter((h): h is string => Boolean(h) && !/^(mailto:|tel:|javascript:|#|whatsapp:)/i.test(h!));
  return { page, links };
}

// ---------- The crawl ----------

const SKIP = /\.(jpe?g|png|gif|webp|svg|pdf|zip|mp4|mp3|docx?|xlsx?|css|js|ico|woff2?)(\?|$)/i;

function sameSite(u: URL, domain: string) {
  const h = u.hostname.replace(/^www\./, "");
  return h === domain;
}

function normal(u: URL) {
  u.hash = "";
  for (const k of [...u.searchParams.keys()]) if (/^(utm_|fbclid|gclid)/i.test(k)) u.searchParams.delete(k);
  return u.toString().replace(/\/$/, "");
}

export async function auditSite(domain: string): Promise<AuditResult> {
  const start = await get(`https://${domain}/`);
  const first = start && start.status > 0 ? start : await get(`http://${domain}/`);
  if (!first || first.status === 0) throw new Error(`Couldn't open ${domain}. Check the address, and that the site is online.`);
  const startUrl = first.url;
  const origin = new URL(startUrl).origin;

  const [robots, sitemap] = await Promise.all([get(`${origin}/robots.txt`, 6000), get(`${origin}/sitemap.xml`, 6000)]);
  const sitemapUrls = sitemap?.status === 200 ? [...sitemap.html.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map((m) => decode(m[1])).filter((u) => !u.endsWith(".xml")) : [];

  const queue: string[] = [startUrl, ...sitemapUrls.slice(0, MAX_PAGES)];
  const seen = new Set<string>();
  const pages: PageResult[] = [];
  const broken: string[] = [];

  while (queue.length && pages.length < MAX_PAGES) {
    const batch: string[] = [];
    while (queue.length && batch.length < 5 && pages.length + batch.length < MAX_PAGES) {
      const next = queue.shift()!;
      let u: URL;
      try {
        u = new URL(next, origin);
      } catch {
        continue;
      }
      if (!sameSite(u, domain) || SKIP.test(u.pathname)) continue;
      const key = normal(u);
      if (seen.has(key)) continue;
      seen.add(key);
      batch.push(u.toString());
    }
    const got = await Promise.all(batch.map((u) => get(u)));
    got.forEach((g, i) => {
      if (!g) return;
      if (g.status >= 400 || g.status === 0) {
        broken.push(batch[i]);
        pages.push({ url: batch[i], status: g.status, ms: g.ms, title: null, description: null, h1: 0, words: 0, canonical: null, noindex: false, imagesNoAlt: 0, kb: 0 });
        return;
      }
      if (!g.type.includes("html")) return;
      const { page, links } = readPage(g.html, g.url, g.status, g.ms);
      pages.push(page);
      for (const l of links) queue.push(new URL(l, g.url).toString());
    });
  }

  const ok = pages.filter((p) => p.status >= 200 && p.status < 400);
  const issues: Issue[] = [];
  const add = (code: string, severity: Severity, title: string, fix: string, list: PageResult[] | string[]) => {
    const urls = list.map((p) => (typeof p === "string" ? p : p.url));
    if (urls.length) issues.push({ code, severity, title, fix, pages: urls });
  };

  add("broken", "error", "Pages that don't open (errors or not found)", "Fix the page or remove links to it. Broken pages waste Google's visits and lose visitors.", broken);
  add("no-title", "error", "Pages with no title", "Give every page a unique title of 30–60 characters with its main keyword, e.g. \"2-Bed Apartments for Sale in Dubai Marina | Your Brand\".", ok.filter((p) => !p.title));
  add("noindex", "error", "Pages hidden from Google (noindex)", "If these pages should appear on Google, remove \"noindex\" from their robots meta tag.", ok.filter((p) => p.noindex));
  add("no-h1", "warning", "Pages with no main heading (H1)", "Add one H1 that says what the page is about.", ok.filter((p) => p.h1 === 0));
  add("many-h1", "notice", "Pages with more than one H1", "Keep one H1 per page and use H2/H3 for sections.", ok.filter((p) => p.h1 > 1));
  add("no-description", "warning", "Pages with no meta description", "Write a 120–160 character summary; Google often shows it under your title.", ok.filter((p) => !p.description));
  add("long-title", "notice", "Titles longer than 60 characters", "Google cuts long titles. Put the important words first.", ok.filter((p) => (p.title?.length ?? 0) > 60));
  add("short-title", "notice", "Titles shorter than 30 characters", "Short titles miss keywords. Add the area, property type or service.", ok.filter((p) => p.title && p.title.length < 30));
  add("long-description", "notice", "Meta descriptions longer than 160 characters", "Shorten them so Google doesn't cut them off.", ok.filter((p) => (p.description?.length ?? 0) > 160));
  add("thin", "warning", "Pages with little text (under 250 words)", "Add useful detail: prices, area guides, amenities, payment plans, FAQs. Thin pages rarely rank.", ok.filter((p) => p.words < 250));
  add("alt", "warning", "Pages with images missing alt text", "Describe each image in its alt text (e.g. \"Living room of a 2-bed in Marina Gate\"). It helps Google Images and screen readers.", ok.filter((p) => p.imagesNoAlt > 0));
  add("no-canonical", "notice", "Pages with no canonical tag", "Add <link rel=\"canonical\"> pointing to the page's own address, so filter and tracking links don't split its ranking.", ok.filter((p) => !p.canonical));
  add("slow", "warning", "Slow pages (over 2.5 seconds to load the HTML)", "Check hosting and caching. Run the speed test on one of these pages for details.", ok.filter((p) => p.ms > 2500));
  add("heavy", "notice", "Heavy pages (HTML over 500 KB)", "Large HTML slows phones down. Remove inline data and unused scripts.", ok.filter((p) => p.kb > 500));

  const byTitle = new Map<string, PageResult[]>();
  for (const p of ok) if (p.title) byTitle.set(p.title.toLowerCase(), [...(byTitle.get(p.title.toLowerCase()) ?? []), p]);
  add("dup-title", "warning", "Pages sharing the same title", "Give each page its own title, so Google knows which one to show.", [...byTitle.values()].filter((g) => g.length > 1).flat());

  const site = { https: startUrl.startsWith("https://"), robots: robots?.status === 200, sitemap: sitemap?.status === 200 && sitemapUrls.length > 0 };
  if (!site.https) add("https", "error", "The site doesn't use HTTPS", "Switch on an SSL certificate (free with most hosts). Google and browsers warn visitors about sites without it.", [startUrl]);
  if (!site.sitemap) add("sitemap", "warning", "No sitemap.xml found", "Add a sitemap at /sitemap.xml (most website builders can make one) and submit it in Google Search Console.", [`${origin}/sitemap.xml`]);
  if (!site.robots) add("robots", "notice", "No robots.txt found", "Add a robots.txt that points to your sitemap.", [`${origin}/robots.txt`]);

  const weight = { error: 10, warning: 4, notice: 1 } as const;
  const penalty = issues.reduce((s, i) => s + weight[i.severity] * Math.min(1, i.pages.length / Math.max(1, ok.length)) * (i.code === "https" ? 3 : 1), 0);
  const order = { error: 0, warning: 1, notice: 2 } as const;
  issues.sort((a, b) => order[a.severity] - order[b.severity] || b.pages.length - a.pages.length);

  return { domain, startUrl, score: Math.max(0, Math.round(100 - penalty * 2)), pages, issues, site };
}
