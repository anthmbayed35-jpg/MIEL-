import fs from "node:fs";
import path from "node:path";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { E2E_PASSWORD, ROOT, USERS } from "../support/e2e-env";

/**
 * THE CARTON PACKAGING on the storefront: every cut-out is drawn with object-fit contain (never cropped), nothing shifts while it loads (CLS under
 * 0.05), nothing scrolls sideways, the largest paint of the home page on an emulated phone is recorded (test-results/carton-metrics.json).
 * CARTON_SHOTS_DIR=name saves screenshots to .scratch/carton/<name>: the three hero slides, the lineup, the collection page, each product gallery,
 * the open menu, the cart drawer with one item and the admin products list, at 390, 768 and 1440.
 */
test.describe.configure({ mode: "default" });
test.setTimeout(180_000);

let ip = 140;
const ctxFor = (browser: Browser, w: number, h: number) =>
  browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 800, isMobile: w < 500 && browser.browserType().name() !== "firefox", deviceScaleFactor: w < 500 ? 2 : 1, extraHTTPHeaders: { "x-forwarded-for": `198.51.107.${ip++}` } });
const WIDTHS: [number, number][] = [[390, 844], [768, 1024], [1440, 900]];
const domClick = (loc: ReturnType<Page["locator"]>) => loc.first().evaluate((e: HTMLElement) => e.click());

async function scrollThrough(page: Page) {
  await page.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += 450) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 50));
    }
    window.scrollTo(0, 0);
  });
  await page.waitForTimeout(500);
}

const watchVitals = (page: Page) =>
  page.addInitScript(() => {
    const w = window as unknown as { __cls: number; __lcp: number };
    w.__cls = 0;
    w.__lcp = 0;
    new PerformanceObserver((l) => {
      for (const e of l.getEntries() as unknown as { value: number; hadRecentInput: boolean }[]) if (!e.hadRecentInput) w.__cls += e.value;
    }).observe({ type: "layout-shift", buffered: true });
    new PerformanceObserver((l) => {
      const last = l.getEntries().pop() as PerformanceEntry & { startTime: number };
      if (last) w.__lcp = last.startTime;
    }).observe({ type: "largest-contentful-paint", buffered: true });
  });

test("cut-outs are never cropped: contain, and their box shows the whole image", async ({ browser }) => {
  const ctx = await ctxFor(browser, 390, 844);
  const page = await ctx.newPage();
  for (const url of ["/", "/collections/the-lineup", "/products/red-burn", "/products/gold"]) {
    await page.goto(url, { waitUntil: "load" });
    await scrollThrough(page);
    const bad = await page.evaluate(() =>
      [...document.images]
        .filter((i) => /(carton-front|carton-angle|sachets)-\d+\.(webp|avif)/.test(i.currentSrc || i.src))
        .filter((i) => getComputedStyle(i).objectFit !== "contain")
        .map((i) => i.currentSrc || i.src),
    );
    expect(bad, `${url}: cut-outs drawn with cover`).toEqual([]);
    const count = await page.evaluate(() => [...document.images].filter((i) => /(carton-front|carton-angle|sachets)-\d+\./.test(i.currentSrc || i.src)).length);
    if (!url.startsWith("/collections/")) expect(count, `${url}: has cut-outs`).toBeGreaterThan(0); // the collection tiles show the card pictures
  }
  await ctx.close();
});

for (const [w, h] of WIDTHS) {
  test(`vitals at ${w}px: CLS under 0.05, no sideways scroll, LCP recorded`, async ({ browser }) => {
    const ctx = await ctxFor(browser, w, h);
    const page = await ctx.newPage();
    await watchVitals(page);
    const out: Record<string, { lcp: number; cls: number }> = {};
    for (const url of ["/", "/collections/the-lineup", "/products/red-burn", "/products/gold", "/products/creatine"]) {
      await page.goto(url, { waitUntil: "load" });
      await page.waitForTimeout(2500);
      await scrollThrough(page);
      const v = await page.evaluate(() => ({ lcp: (window as unknown as { __lcp: number }).__lcp, cls: (window as unknown as { __cls: number }).__cls, over: document.documentElement.scrollWidth - window.innerWidth }));
      out[url] = { lcp: Math.round(v.lcp), cls: Math.round(v.cls * 1000) / 1000 };
      expect(v.cls, `${url} CLS`).toBeLessThan(0.05);
      expect(v.over, `${url} horizontal scroll`).toBeLessThanOrEqual(0);
    }
    const file = path.join(ROOT, "test-results", "carton-metrics.json");
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const prev = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {};
    prev[`${w}`] = out;
    fs.writeFileSync(file, JSON.stringify(prev, null, 2));
    await ctx.close();
  });
}

const SHOTS = process.env.CARTON_SHOTS_DIR;
async function signIn(page: Page) {
  await page.goto("/admin/login");
  await page.locator("input[name=email]").fill(USERS.owner.email);
  await page.locator("input[name=password]").fill(E2E_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/admin(\?.*)?$/);
}

for (const [w, h] of WIDTHS) {
  test(`shots at ${w}px`, async ({ browser }) => {
    test.skip(!SHOTS, "set CARTON_SHOTS_DIR=name");
    const dir = path.join(ROOT, ".scratch", "carton", SHOTS!);
    fs.mkdirSync(dir, { recursive: true });
    const ctx = await ctxFor(browser, w, h);
    const page = await ctx.newPage();
    const shot = (name: string, full = false) => page.screenshot({ path: path.join(dir, `${name}-${w}.png`), fullPage: full });

    // the three hero slides
    await page.goto("/", { waitUntil: "load" });
    await page.waitForTimeout(1200);
    await domClick(page.getByRole("button", { name: /Pause slideshow/ }));
    for (const [k, name] of ["red-burn", "gold", "creatine"].entries()) {
      await domClick(page.getByRole("button", { name: new RegExp(`Go to slide ${k + 1}`) }));
      await page.waitForTimeout(900);
      await shot(`hero-${name}`);
    }
    // the lineup section of the home page
    await page.locator("#shop").scrollIntoViewIfNeeded();
    await page.waitForTimeout(700);
    await shot("home-lineup");
    await page.locator("#blocks").scrollIntoViewIfNeeded();
    await page.waitForTimeout(700);
    await shot("home-blocks");
    // the collection page
    await page.goto("/collections/the-lineup", { waitUntil: "load" });
    await scrollThrough(page);
    await shot("collection", true);
    // each product page: top (gallery) and the "what you get" block
    for (const slug of ["red-burn", "gold", "creatine"]) {
      await page.goto(`/products/${slug}`, { waitUntil: "load" });
      await scrollThrough(page);
      await shot(`product-${slug}`);
      if (w === 390) {
        const track = page.locator("[class*='snap-x']").first();
        const n = await track.locator("> li").count();
        for (let k = 1; k < Math.min(n, 4); k++) {
          await track.evaluate((el, i) => el.scrollTo({ left: i * el.clientWidth, behavior: "instant" as ScrollBehavior }), k);
          await page.waitForTimeout(350);
          await shot(`product-${slug}-slide${k + 1}`);
        }
      }
    }
    // the open menu and the cart with one item
    await page.goto("/", { waitUntil: "load" });
    await domClick(page.getByRole("button", { name: "MENU" }));
    await page.waitForTimeout(1500);
    await shot("menu");
    await page.keyboard.press("Escape");
    await page.goto("/collections/the-lineup", { waitUntil: "load" });
    await domClick(page.locator("article[data-product='gold']").getByRole("button", { name: /ADD TO CART/ }));
    await page.waitForTimeout(1200);
    await shot("cart");
    await ctx.close();

    // the admin products list
    const actx = await ctxFor(browser, w, h);
    const apage = await actx.newPage();
    await signIn(apage);
    await apage.goto("/admin/products", { waitUntil: "load" });
    await apage.waitForTimeout(800);
    await apage.screenshot({ path: path.join(dir, `admin-products-${w}.png`), fullPage: true });
    await actx.close();
  });
}

test("every product page opens its gallery on its primary photo, the carton front", async ({ page }) => {
  for (const [slug, first] of [["red-burn", "red-burn-carton-front"], ["gold", "gold-carton-front"], ["creatine", "creatine-carton-front"]] as const) {
    await page.goto(`/products/${slug}`, { waitUntil: "load" });
    const src = await page.locator("[class*='snap-x'] img").first().getAttribute("src");
    expect(src, slug).toContain(first);
  }
});
