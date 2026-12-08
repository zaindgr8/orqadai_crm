import { describe, expect, it } from "vitest";
import { cleanDomain, DOMAIN_RE, monthStart } from "@/server/seo/dataforseo";
import { publicUrl, readPage } from "@/server/seo/audit";
import { reportKey } from "@/server/seo/tools";

describe("cleanDomain", () => {
  it("strips scheme, www, path and case", () => {
    expect(cleanDomain("https://www.MarinaHeights.ae/listings?x=1")).toBe("marinaheights.ae");
    expect(cleanDomain("sub.example.com")).toBe("sub.example.com");
    expect(cleanDomain("  ")).toBe("");
  });
  it("only accepts real domains", () => {
    expect(DOMAIN_RE.test("marinaheights.ae")).toBe(true);
    expect(DOMAIN_RE.test("localhost")).toBe(false);
    expect(DOMAIN_RE.test(cleanDomain("http://10.0.0.1"))).toBe(false);
  });
});

describe("monthStart", () => {
  it("is the first of the month, UTC", () => {
    expect(monthStart(new Date("2026-12-08T15:00:00Z")).toISOString()).toBe("2026-12-01T00:00:00.000Z");
  });
});

describe("reportKey", () => {
  it("is the same for the same search in the same market", () => {
    expect(reportKey({ locationCode: 2784, languageCode: "en" }, " Dubai Marina ")).toBe("dubai marina|2784|en");
  });
});

describe("site audit page reader", () => {
  const html = `<html><head><title>2-Bed Apartments in Dubai Marina | Marina Heights</title>
    <meta name="description" content="Browse 2-bed apartments &amp; penthouses.">
    <link rel="canonical" href="https://marinaheights.ae/2-bed">
    <meta name="robots" content="index,follow"></head>
    <body><h1>Apartments</h1><img src="a.jpg"><img src="b.jpg" alt="Living room">
    <script>var junk = "lots of words here that are not content";</script>
    <a href="/villas">Villas</a><a href="mailto:x@y.com">Mail</a><a href="#top">Top</a>
    <p>Hello world</p></body></html>`;

  it("reads title, description, headings, images and links", () => {
    const { page, links } = readPage(html, "https://marinaheights.ae/2-bed", 200, 120);
    expect(page.title).toBe("2-Bed Apartments in Dubai Marina | Marina Heights");
    expect(page.description).toBe("Browse 2-bed apartments & penthouses.");
    expect(page.canonical).toBe("https://marinaheights.ae/2-bed");
    expect(page.h1).toBe(1);
    expect(page.imagesNoAlt).toBe(1);
    expect(page.noindex).toBe(false);
    expect(page.words).toBeLessThan(10);
    expect(links).toEqual(["/villas"]);
  });

  it("spots noindex", () => {
    expect(readPage('<meta name="robots" content="noindex">', "https://x.ae/", 200, 1).page.noindex).toBe(true);
  });
});

describe("publicUrl", () => {
  it("refuses private and odd addresses without a network lookup", async () => {
    for (const u of ["http://127.0.0.1/", "http://10.1.2.3/", "http://192.168.1.1/", "http://169.254.169.254/latest", "http://[::1]/", "ftp://example.com/", "http://localhost:3000/", "http://a:b@example.com/"]) {
      expect(await publicUrl(u)).toBeNull();
    }
  });
});
