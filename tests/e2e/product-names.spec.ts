import fs from "node:fs";
import path from "node:path";
import { expect, test, type APIRequestContext } from "@playwright/test";
import { BASE_URL, COPY_OFF_URL, ROOT } from "../support/e2e-env";
import { withThreeSlides } from "../support/hero-three";

/**
 * The product names ENDURANCE HONEY, ENERGY HONEY and STRENGTH HONEY, everywhere and in BOTH copy modes (COPY_CLAIMS on and off): no old descriptor in the
 * rendered HTML of the home page (which contains the hero slides, the lineup, the colour blocks, the side menu and the cart drawer), the collection page, each
 * product page or the sitemap; the <title>, og:title, twitter:title, description and structured data of every product page; and the cart and menu once opened.
 * NAMES_SHOTS_DIR=name saves screenshots to .scratch/names/<name> (390px).
 */
test.describe.configure({ mode: "default" });
test.setTimeout(120_000);
withThreeSlides();

/** Every old descriptor (brand-level "HONEY FOR PERFORMANCE" / "HONEY FOR TRAINING" are not product descriptors and stay). */
const OLD = /honey for (endurance|energy|strength|distance|work|the work)|energy and focus|creatine,? no scoop/i;
const NAMES = [
  { slug: "red-burn", name: "RED BURN", tag: "ENDURANCE HONEY", full: "RED BURN Endurance Honey" },
  { slug: "gold", name: "GOLD", tag: "ENERGY HONEY", full: "GOLD Energy Honey" },
  { slug: "creatine", name: "CREATINE", tag: "STRENGTH HONEY", full: "CREATINE Strength Honey" },
];
const SERVERS: [string, string][] = [["claims on", BASE_URL], ["claims off", COPY_OFF_URL]];

const html = async (request: APIRequestContext, url: string) => {
  const r = await request.get(url);
  expect(r.status(), url).toBe(200);
  return r.text();
};
const meta = (h: string, attr: "property" | "name", key: string) => h.match(new RegExp(`<meta ${attr}="${key}" content="([^"]*)"`))?.[1] ?? "";
const decode = (s: string) => s.replace(/&amp;/g, "&").replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"');

for (const [mode, base] of SERVERS) {
  test(`${mode}: no old descriptor in the HTML of the home page, the collection page, any product page or the sitemap`, async ({ request }) => {
    for (const u of ["/", "/collections/the-lineup", ...NAMES.map((n) => `/products/${n.slug}`), "/sitemap.xml"]) {
      const h = await html(request, `${base}${u}`);
      const hit = h.match(OLD);
      expect(hit?.[0] ?? null, `${mode} ${u} still has an old descriptor`).toBeNull();
    }
    // the new names are on the home page (hero slides, lineup, colour blocks, menu) and on the collection page
    const home = await html(request, `${base}/`);
    const col = await html(request, `${base}/collections/the-lineup`);
    for (const n of NAMES) {
      expect(home, `${mode} home has ${n.tag}`).toMatch(new RegExp(n.tag, "i"));
      expect(col, `${mode} collection has ${n.tag}`).toMatch(new RegExp(n.tag, "i"));
    }
  });

  for (const n of NAMES)
    test(`${mode}: /products/${n.slug} has the title "${n.name} | ${n.tag}" and matching og, twitter, description and structured data`, async ({ request }) => {
      const h = await html(request, `${base}/products/${n.slug}`);
      expect(decode(h.match(/<title>([^<]*)<\/title>/)![1])).toBe(`${n.name} | ${n.tag} | MIEL+`);
      expect(decode(meta(h, "property", "og:title"))).toBe(`${n.name} | ${n.tag} | MIEL+`);
      expect(decode(meta(h, "name", "twitter:title"))).toBe(`${n.name} | ${n.tag} | MIEL+`);
      const desc = decode(meta(h, "name", "description"));
      expect(desc.toLowerCase().startsWith(`${n.tag.toLowerCase()}.`), desc).toBe(true);
      expect(decode(meta(h, "property", "og:description"))).toBe(desc);
      const ld = JSON.parse(decode(h.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)![1]).replace(/\\u003c/g, "<"));
      expect(ld["@type"]).toBe("Product");
      expect(ld.name).toBe(n.full);
      const col = await html(request, `${base}/collections/the-lineup`);
      const lds = [...col.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(decode(m[1])));
      const items = lds.find((l) => l["@type"] === "CollectionPage").mainEntity.itemListElement.map((i: { name: string }) => i.name);
      expect(items).toContain(n.full);
    });
}

test("the hero slides, the open menu and the cart drawer show the new names and no old text", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: browser.browserType().name() !== "firefox", deviceScaleFactor: 2, extraHTTPHeaders: { "x-forwarded-for": "198.51.110.7" } });
  const page = await ctx.newPage();
  await page.goto("/", { waitUntil: "load" });
  await page.waitForTimeout(800);
  // each hero slide: headline line 2 is the name
  const heads = await page.locator("#top .hs-slide h1, #top .hs-slide h2").evaluateAll((els) => els.map((e) => [...e.querySelectorAll(".hs-line")].map((l) => (l as HTMLElement).innerText.trim()).join(" ")));
  expect(heads).toEqual(["RED BURN ENDURANCE HONEY", "GOLD ENERGY HONEY", "CREATINE STRENGTH HONEY"]);
  // the open menu
  await page.getByRole("button", { name: "MENU" }).evaluate((e: HTMLElement) => e.click());
  const menu = page.locator("#site-menu");
  await expect(menu).toBeVisible();
  const menuText = await menu.innerText();
  for (const n of NAMES) expect(menuText.toUpperCase()).toContain(n.tag);
  expect(menuText).not.toMatch(OLD);
  // the cart drawer with one item
  await page.keyboard.press("Escape");
  await page.goto("/collections/the-lineup", { waitUntil: "load" });
  await page.locator("article[data-product='gold']").getByRole("button", { name: /ADD TO CART/ }).evaluate((e: HTMLElement) => e.click());
  await page.waitForTimeout(800);
  const drawer = await page.getByRole("dialog", { name: "Your cart" }).innerText();
  expect(drawer).toContain("GOLD");
  expect(drawer).not.toMatch(OLD);
  // the whole rendered page, after hydration, still has none
  expect(await page.content()).not.toMatch(OLD);
  await ctx.close();
});

test("shots at 390px: the three slides, the lineup cards, a product page, with the new names unwrapped and inside the screen", async ({ browser }) => {
  const dir = process.env.NAMES_SHOTS_DIR ? path.join(ROOT, ".scratch", "names", process.env.NAMES_SHOTS_DIR) : null;
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: browser.browserType().name() !== "firefox", deviceScaleFactor: 2, extraHTTPHeaders: { "x-forwarded-for": "198.51.110.8" } });
  const page = await ctx.newPage();
  const fits = async (sel: string) =>
    page.locator(sel).evaluateAll((els) => (els as HTMLElement[]).filter((e) => e.getBoundingClientRect().width > 0).map((e) => ({ t: e.innerText.trim(), right: e.getBoundingClientRect().right, over: e.scrollWidth - e.clientWidth, lines: Math.round(e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight || "20")) })));
  if (dir) fs.mkdirSync(dir, { recursive: true });
  await page.goto("/", { waitUntil: "load" });
  await page.waitForTimeout(1000);
  await page.getByRole("button", { name: /Pause slideshow/ }).evaluate((e: HTMLElement) => e.click());
  for (const [k, n] of NAMES.entries()) {
    await page.getByRole("button", { name: new RegExp(`Go to slide ${k + 1}`) }).evaluate((e: HTMLElement) => e.click());
    await page.waitForTimeout(900);
    const h = await page.locator("#top .hs-slide[data-active] h1, #top .hs-slide[data-active] h2").first().locator(".hs-line").evaluateAll((els) => (els as HTMLElement[]).map((e) => ({ t: e.innerText.trim(), right: e.getBoundingClientRect().right, h: e.getBoundingClientRect().height, fs: parseFloat(getComputedStyle(e).fontSize) })));
    expect(h[1].t).toBe(n.tag);
    expect(h[1].right, `${n.tag} stays inside the screen`).toBeLessThanOrEqual(390);
    expect(h[1].h / h[1].fs, `${n.tag} is one line`).toBeLessThan(1.4);
    if (dir) await page.screenshot({ path: path.join(dir, `slide-${n.slug}-390.png`) });
  }
  await page.locator("#shop").scrollIntoViewIfNeeded();
  await page.waitForTimeout(600);
  // the lineup is a carousel (the next card sits to the right of the screen by design): each name must fit inside its own card, on at most two lines
  for (const x of await fits("#shop h3 + p")) {
    expect(x.over, x.t + " does not overflow its card").toBeLessThanOrEqual(1);
    expect(x.lines, x.t + " wraps to at most two lines").toBeLessThanOrEqual(2);
  }
  if (dir) await page.screenshot({ path: path.join(dir, "lineup-390.png") });
  await page.locator("#blocks").scrollIntoViewIfNeeded();
  await page.waitForTimeout(500);
  for (const x of await fits("#blocks h2")) {
    expect(x.right, x.t).toBeLessThanOrEqual(390);
    expect(x.over, `${x.t} does not overflow its box`).toBeLessThanOrEqual(1);
  }
  if (dir) await page.screenshot({ path: path.join(dir, "blocks-390.png") });
  await page.goto("/products/gold", { waitUntil: "load" });
  await page.waitForTimeout(800);
  const tag = await page.getByTestId("tagline").evaluate((e) => ({ t: (e as HTMLElement).innerText.trim(), right: e.getBoundingClientRect().right }));
  expect(tag.t).toBe("ENERGY HONEY");
  expect(tag.right).toBeLessThanOrEqual(390);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  if (dir) {
    await page.evaluate(() => window.scrollTo(0, 560));
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(dir, "product-gold-390.png") });
  }
  await ctx.close();
});

