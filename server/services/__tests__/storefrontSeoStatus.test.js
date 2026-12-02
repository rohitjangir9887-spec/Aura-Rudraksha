import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import {
  generateRobotsTxt,
  generateSitemapXml,
  invalidateSeoProductCache,
  renderSsrHtml,
} from "../seoService.js";
import { inMemoryStore } from "../../data/inMemoryStore.js";
import { defaultProducts } from "../../data/defaultData.js";

const template = '<html><head><title>Store</title></head><body><div id="root"></div></body></html>';
const request = { headers: {}, protocol: "https", get: () => "aurarudraksha.bond" };

afterEach(() => {
  inMemoryStore.isProductsSyncedFromDb = false;
  inMemoryStore.products = [];
  invalidateSeoProductCache();
});

describe("Storefront server response", () => {
  it.each([
    "/nonexistent-store-page",
    "/product/known-shape/other-segment",
    "/product/asdfqwer",
    "/product/15-mukhi-rudraksha",
  ])("returns HTTP 404 and noindex for %s", async pathname => {
    inMemoryStore.isProductsSyncedFromDb = true;
    inMemoryStore.products = defaultProducts;
    const { status, html } = await renderSsrHtml(pathname, request, template);
    expect(status).toBe(404);
    expect(html).toContain('content="noindex, nofollow"');
  });

  it("redirects /product and /product/ to /shop with HTTP 301", async () => {
    const res1 = await renderSsrHtml("/product", request, template);
    const res2 = await renderSsrHtml("/product/", request, template);
    expect(res1.status).toBe(301);
    expect(res1.redirectUrl).toBe("/shop");
    expect(res2.status).toBe(301);
    expect(res2.redirectUrl).toBe("/shop");
  });

  it("uses short canonical URL and clean H1 on /product/5-mukhi-rudraksha without canonical loop", async () => {
    inMemoryStore.isProductsSyncedFromDb = true;
    inMemoryStore.products = [
      {
        id: "5-mukhi-prod",
        name: "5 Mukhi Nepali Rudraksha | Buy Online",
        slug: "5-mukhi-rudraksha-nepali-original-lab-certified-buy-online",
        category: "Rudraksha",
        mukhi: "5",
        price: 499,
        mrp: 1499,
        status: "Published",
        img: "https://example.com/5mukhi.webp",
      },
    ];
    const { status, html } = await renderSsrHtml("/product/5-mukhi-rudraksha", request, template);
    expect(status).toBe(200);
    expect(html).toContain('rel="canonical" href="https://aurarudraksha.bond/product/5-mukhi-rudraksha"');
    expect(html).not.toContain("5-mukhi-rudraksha-nepali-original-lab-certified-buy-online");
    expect(html).toMatch(/<h1>[^<]*5 Mukhi[^<]*<\/h1>/i);
    expect(html).not.toMatch(/<h1>[^<]*\|\s*Buy Online/i);
  });

  it("renders unique SSR H1 tags across distinct storefront pages", async () => {
    inMemoryStore.isProductsSyncedFromDb = true;
    inMemoryStore.products = defaultProducts;
    const paths = ["/", "/shop", "/product/5-mukhi-rudraksha", "/cart", "/rudraksha/5-mukhi"];
    const h1s = [];
    for (const pathname of paths) {
      const { html } = await renderSsrHtml(pathname, request, template);
      const match = html.match(/<h1>([\s\S]*?)<\/h1>/i);
      expect(match, `Missing SSR H1 on ${pathname}`).toBeTruthy();
      h1s.push(match[1].trim());
    }
    expect(new Set(h1s).size).toBe(paths.length);
  });

  it.each(["/shop", "/contact-us", "/about", "/rudraksha/7-mukhi"])("keeps %s available", async pathname => {
    const { status } = await renderSsrHtml(pathname, request, template);
    expect(status).toBe(200);
  });

  it("retains private order routes without making them indexable", async () => {
    const { status, html } = await renderSsrHtml("/my-orders", request, template);
    expect(status).toBe(200);
    expect(html).toContain('content="noindex, nofollow"');
  });

  it("serves the same crawl restrictions from static and dynamic robots.txt without exposing secret admin path", () => {
    const robots = generateRobotsTxt(request);
    const file = readFileSync(new URL("../../../public/robots.txt", import.meta.url), "utf8");
    const [directives] = robots.trim().split(/\n\n/);
    expect(robots).toBe(file);
    expect(robots).not.toContain("aura-control-8740");
    expect(directives).toContain("User-agent: *\nUser-agent: AdsBot-Google\nUser-agent: AdsBot-Google-Mobile");
    for (const prefix of ["/account", "/checkout", "/admin", "/api/"]) {
      expect(directives.split("\n")).toContain(`Disallow: ${prefix}`);
    }
  });

  it("generates W3C-compliant sitemap with YYYY-MM-DD lastmod, short product URLs, and only live Mukhi categories", async () => {
    inMemoryStore.isProductsSyncedFromDb = true;
    inMemoryStore.products = defaultProducts;
    const xml = await generateSitemapXml(request);
    const lastmods = [...xml.matchAll(/<lastmod>([^<]+)<\/lastmod>/g)].map(m => m[1]);
    expect(lastmods.length).toBeGreaterThan(10);
    for (const dt of lastmods) {
      expect(dt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
    expect(xml).toContain("https://aurarudraksha.bond/product/5-mukhi-rudraksha");
    expect(xml).not.toContain("-buy-online");
    expect(xml).toContain("https://aurarudraksha.bond/rudraksha/14-mukhi");
    expect(xml).not.toContain("https://aurarudraksha.bond/rudraksha/15-mukhi");
    expect(xml).not.toContain("https://aurarudraksha.bond/rudraksha/21-mukhi");
  });
});

