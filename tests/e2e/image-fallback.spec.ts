import { expect, test, type Browser, type Page } from "@playwright/test";
import { saveThreeSlides } from "../support/hero-three";
import { exec } from "../support/e2e-db";

/**
 * A picture can never show as a broken-image icon or as its raw alt text (components/FallbackImg.tsx): a dark placeholder while it loads, one automatic
 * retry, then a neutral dark panel with the product name. Checked on the collection tile, the menu thumbnail and the hero slideshow, with the files
 * blocked or slowed in the browser.
 */
test.describe.configure({ mode: "default" });
test.setTimeout(90_000);

let ip = 190;
const phone = async (browser: Browser) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: browser.browserType().name() !== "firefox", deviceScaleFactor: 2, extraHTTPHeaders: { "x-forwarded-for": `198.51.109.${ip++}` } });
  return { ctx, page: await ctx.newPage() };
};
const brokenIcons = (page: Page) => page.evaluate(() => [...document.images].filter((i) => i.complete && i.naturalWidth === 0 && (i.currentSrc || i.src)).map((i) => i.currentSrc || i.src));
const urls = (page: Page) => {
  const seen: string[] = [];
  page.on("request", (r) => seen.push(r.url()));
  return seen;
};

test("a picture that fails twice becomes a dark panel with the product name: no alt text, no broken-image icon, one retry", async ({ browser }) => {
  const { ctx, page } = await phone(browser);
  const seen = urls(page);
  await page.route("**/gold-card-*", (r) => r.abort());
  await page.goto("/collections/the-lineup", { waitUntil: "load" });
  const tile = page.locator("article[data-product='gold']");
  const panel = tile.locator("[data-img-failed]");
  await expect(panel).toHaveCount(1, { timeout: 15_000 });
  await expect(panel).toHaveText("GOLD"); // the product name, not "GOLD carton, 12 sachets"
  expect(await tile.innerText()).not.toMatch(/carton, 12 sachets/);
  expect(await panel.evaluate((e) => getComputedStyle(e).backgroundColor)).toBe("rgb(28, 26, 23)");
  expect(await tile.locator("img").count()).toBe(0); // the failed <img> is gone: no broken-image icon
  expect(await brokenIcons(page)).toEqual([]);
  // one automatic retry (a new, cache-busted request), then it stops
  expect(seen.filter((u) => /gold-card-.*\?r=1/.test(u)).length).toBeGreaterThanOrEqual(1);
  expect(seen.filter((u) => /gold-card-.*\?r=2/.test(u))).toEqual([]);
  // the others are untouched
  await expect(page.locator("article[data-product='red-burn'] [data-img-failed]")).toHaveCount(0);
  await expect(page.locator("article[data-product='red-burn'] img").first()).toBeVisible();
  await ctx.close();
});

test("a picture that fails once and loads on the retry shows normally", async ({ browser }) => {
  const { ctx, page } = await phone(browser);
  let failed = 0;
  await page.route("**/gold-card-*", (r) => {
    if (failed++ === 0) return r.abort();
    return r.continue();
  });
  await page.goto("/collections/the-lineup", { waitUntil: "load" });
  const tile = page.locator("article[data-product='gold']");
  await expect.poll(async () => tile.locator("img").first().evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0), { timeout: 15_000 }).toBe(true);
  await expect(tile.locator("[data-img-failed]")).toHaveCount(0);
  await expect(tile.locator("[data-img-loading]")).toHaveCount(0);
  expect(failed).toBeGreaterThanOrEqual(2);
  await ctx.close();
});

test("while a picture loads there is a dark placeholder of the right size, which goes away when it has loaded", async ({ browser }) => {
  const { ctx, page } = await phone(browser);
  await page.route("**/gold-card-*", async (r) => {
    await new Promise((res) => setTimeout(res, 2500));
    await r.continue();
  });
  await page.goto("/collections/the-lineup", { waitUntil: "load" });
  const tile = page.locator("article[data-product='gold']");
  await tile.scrollIntoViewIfNeeded();
  const ph = tile.locator("[data-img-loading]");
  await expect(ph).toHaveCount(1, { timeout: 10_000 });
  const box = (await ph.boundingBox())!;
  expect(box.width).toBeGreaterThan(150); // it fills the picture box (the box has its own aspect ratio, so nothing jumps)
  expect(box.height).toBeGreaterThan(150);
  await expect(ph).toHaveCount(0, { timeout: 15_000 });
  await expect(tile.locator("img").first()).toBeVisible();
  await ctx.close();
});

test("the menu thumbnails and the hero slideshow fall back the same way, and a failed decorative background leaves a quiet dark panel", async ({ browser }) => {
  saveThreeSlides();
  const { ctx, page } = await phone(browser);
  await page.route("**/*-carton-front-*", (r) => r.abort());
  await page.route("**/red-burn-carton-angle-*", (r) => r.abort());
  await page.route("**/media/slides/slide-red-burn-*", (r) => r.abort());
  await page.goto("/", { waitUntil: "load" });
  // the first hero slide: the product image is replaced by the name, the background by a plain dark panel, the headline and button stay
  const slide = page.locator("#top .hs-slide[data-active]").first();
  await expect(slide.locator("[data-img-failed]").first()).toBeVisible({ timeout: 15_000 });
  const texts = await slide.locator("[data-img-failed]").allInnerTexts();
  expect(texts.map((t) => t.trim()).filter(Boolean)).toEqual(["RED BURN"]); // only the product image names itself; the decorative background says nothing
  expect(await slide.innerText()).not.toMatch(/carton, 12 sachets/);
  await expect(slide.getByRole("link", { name: "SHOP RED BURN" })).toBeVisible();
  // the open menu: cards keep their name and price; the thumbnail is a name panel
  await page.getByRole("button", { name: "MENU" }).evaluate((e: HTMLElement) => e.click());
  const menu = page.locator("#site-menu");
  await expect(menu.locator("[data-img-failed]")).toHaveCount(3, { timeout: 15_000 });
  expect((await menu.locator("[data-img-failed]").allInnerTexts()).map((t) => t.trim())).toEqual(["RED BURN", "GOLD", "CREATINE"]);
  expect(await brokenIcons(page)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  await ctx.close();
  exec("DELETE FROM pages_content WHERE key = 'hero_slides'");
});
