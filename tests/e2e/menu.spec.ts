import fs from "node:fs";
import path from "node:path";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { ROOT } from "../support/e2e-env";
import { exec, one, query } from "../support/e2e-db";

/**
 * THE SIDE MENU (hamburger): the BECOME AN AMBASSADOR link next to SHOP and FAQ (and in the footer's Company column), and the three product
 * cards showing the CARTON PACKSHOT of each product record, present the moment the menu opens. The menu is opened right after the page has
 * loaded and every product image must already be loaded (naturalWidth above 0), be the first gallery image of its product, and sit in the
 * lineup order. MENU_SHOTS_DIR=before|after also saves cold-cache Slow 4G screenshots (.scratch/menu/<dir>/) at 360, 390 and 1440.
 */
test.describe.configure({ mode: "default" });
let ip = 90;
const ctxFor = (browser: Browser, w: number, h: number) =>
  browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 800, isMobile: w < 500 && browser.browserType().name() !== "firefox", deviceScaleFactor: 2, extraHTTPHeaders: { "x-forwarded-for": `198.51.105.${ip++}` } });

const openMenu = (page: Page) => page.getByRole("button", { name: "MENU" }).evaluate((e: HTMLElement) => e.click());

const SIZES: [number, number][] = [[360, 640], [390, 844], [1440, 900]];

for (const [w, h] of SIZES) {
  test(`menu at ${w}px: the Ambassador link, and the three carton packshots loaded the moment it opens`, async ({ browser }) => {
    const ctx = await ctxFor(browser, w, h);
    const page = await ctx.newPage();
    await page.goto("/", { waitUntil: "load" });
    await openMenu(page);
    const menu = page.locator("#site-menu");
    await expect(menu).toBeVisible();

    // the new link, after FAQ, with the agreed wording and a 48px tap target
    const labels = await menu.locator("nav[aria-label='Primary'] a").allInnerTexts();
    expect(labels.map((t) => t.replace(/\s+/g, " ").trim())).toEqual(["SHOP THE LINEUP", "FAQ", "BECOME AN AMBASSADOR"]);
    const amb = menu.getByRole("link", { name: "BECOME AN AMBASSADOR" });
    await expect(amb).toHaveAttribute("href", "/ambassadors");
    expect((await amb.boundingBox())!.height).toBeGreaterThanOrEqual(48);
    expect((await amb.boundingBox())!.x + (await amb.boundingBox())!.width).toBeLessThanOrEqual(w);

    // product cards: RED BURN, GOLD, CREATINE in lineup order, each with its carton packshot loaded
    const cards = menu.locator("ul").filter({ has: page.locator('a[href^="/products/"]') }).last().locator("> li");
    await expect(cards).toHaveCount(3);
    const names = await cards.locator(".display").allInnerTexts();
    expect(names.map((n) => n.trim())).toEqual(["RED BURN", "GOLD", "CREATINE"]);
    await expect
      .poll(() => menu.locator("img").evaluateAll((imgs) => (imgs as HTMLImageElement[]).filter((i) => !(i.complete && i.naturalWidth > 0)).length), { timeout: 5000, message: "every menu product image is loaded" })
      .toBe(0);
    const imgs = await menu.locator("img").evaluateAll((els) => (els as HTMLImageElement[]).map((i) => ({ src: new URL(i.currentSrc || i.src).pathname, alt: i.alt, w: i.naturalWidth, box: i.getBoundingClientRect().width })));
    expect(imgs).toHaveLength(3);
    // the image is the first one of the product's own gallery (what the product page shows first), as a 480px thumbnail
    for (const [k, slug] of ["red-burn", "gold", "creatine"].entries()) {
      const first = one<{ src: string }>("SELECT pi.src FROM product_images pi JOIN products p ON p.id = pi.product_id WHERE p.slug = ? ORDER BY pi.sort LIMIT 1", slug)!.src;
      expect(imgs[k].src, slug).toBe(`${first}-480.webp`);
      expect(imgs[k].alt).toMatch(new RegExp(`${slug.replace("-", " ")} carton`, "i"));
      expect(imgs[k].w).toBeGreaterThan(0);
      expect(imgs[k].box).toBeGreaterThan(40);
    }
    // no lifestyle photos in the menu
    expect(await menu.locator("img[src*='/media/']").count()).toBe(0);
    // no sideways scroll, no overflow past the screen
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    for (const a of await menu.locator("a").all()) expect((await a.boundingBox())!.height, "tap target").toBeGreaterThanOrEqual(47.5);

    // choosing the link: the menu closes, /ambassadors opens at its top
    await amb.evaluate((e: HTMLElement) => e.click());
    await page.waitForURL(/\/ambassadors$/);
    await expect(page.locator("#site-menu")).toHaveCount(0);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    // the footer has it too, under Company
    const footer = page.locator("footer nav[aria-label='Company']");
    await expect(footer.getByRole("link", { name: "BECOME AN AMBASSADOR" })).toHaveAttribute("href", "/ambassadors");
    await ctx.close();
  });
}

test("the links come from the saved list: rename, hide from the menu, keep in the footer", async ({ browser }) => {
  exec("DELETE FROM pages_content WHERE key = 'nav_links'");
  exec(
    "INSERT INTO pages_content (key, value, version, updated_at) VALUES ('nav_links', ?, 1, ?)",
    JSON.stringify([
      { id: "shop", label: "SHOP", href: "/#shop", enabled: true, menu: true, footer: false },
      { id: "faq", label: "QUESTIONS", href: "/#faq", enabled: true, menu: true, footer: false },
      { id: "ambassador", label: "JOIN THE TEAM", href: "/ambassadors", enabled: true, menu: false, footer: true },
    ]),
    new Date().toISOString(),
  );
  try {
    const ctx = await ctxFor(browser, 390, 844);
    const page = await ctx.newPage();
    await page.goto("/", { waitUntil: "load" });
    await openMenu(page);
    const labels = await page.locator("#site-menu nav[aria-label='Primary'] a").allInnerTexts();
    // the untouched old SHOP link (label SHOP, address /#shop) is upgraded to SHOP THE LINEUP; the renamed FAQ stays as saved
    expect(labels.map((t) => t.trim())).toEqual(["SHOP THE LINEUP", "QUESTIONS"]);
    await expect(page.locator("footer nav[aria-label='Company']").getByRole("link", { name: "JOIN THE TEAM" })).toBeVisible();
    await ctx.close();
  } finally {
    exec("DELETE FROM pages_content WHERE key = 'nav_links'");
  }
});

const SHOTS = process.env.MENU_SHOTS_DIR;
test("shots: the menu opened right after a cold load on Slow 4G", async ({ browser }) => {
  test.skip(!SHOTS, "set MENU_SHOTS_DIR=before|after");
  test.setTimeout(240_000);
  const dir = path.join(ROOT, ".scratch", "menu", SHOTS!);
  fs.mkdirSync(dir, { recursive: true });
  const slugs = query<{ slug: string }>("SELECT slug FROM products WHERE status = 'active' ORDER BY sort").map((r) => r.slug);
  void slugs;
  for (const [w, h] of SIZES) {
    const ctx = await ctxFor(browser, w, h);
    const page = await ctx.newPage();
    const cdp = await ctx.newCDPSession(page);
    await cdp.send("Network.enable");
    await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
    await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 });
    await page.goto("/", { waitUntil: "load" });
    await openMenu(page);
    await page.waitForTimeout(350);
    await page.screenshot({ path: path.join(dir, `${w}-open-0.4s.png`) });
    await page.waitForTimeout(3500);
    await page.screenshot({ path: path.join(dir, `${w}-open-4s.png`) });
    const state = await page.locator("#site-menu img").evaluateAll((els) => (els as HTMLImageElement[]).map((i) => ({ src: i.currentSrc || i.src, loaded: i.complete && i.naturalWidth > 0 })));
    fs.writeFileSync(path.join(dir, `${w}-images.json`), JSON.stringify(state, null, 1));
    await ctx.close();
  }
});
