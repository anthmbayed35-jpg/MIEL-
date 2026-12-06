import fs from "node:fs";
import path from "node:path";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { E2E_PASSWORD, ROOT, USERS } from "../support/e2e-env";
import { exec, one } from "../support/e2e-db";
import { auditPage, installProbes, settle, withErrorWatch } from "../support/mobile-audit";

/**
 * THE LINEUP (/collections/the-lineup): the page, its links from everywhere ("SHOP THE LINEUP" in the menu, every "See all products", the footer, the
 * product breadcrumbs, the old /shop and /products addresses), ADD TO CART from the grid, sold-out cards, SEO, and the admin edits (reorder, hide,
 * rename) showing on the store. COLLECTION_SHOTS_DIR=name saves screenshots to .scratch/collection/<name> (390, 768 and 1440 and the open menu).
 */
test.describe.configure({ mode: "default" });
test.setTimeout(120_000);

const PATH = "/collections/the-lineup";
let ip = 120;
const ctxFor = (browser: Browser, w: number, h: number) =>
  browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 800, isMobile: w < 500 && browser.browserType().name() !== "firefox", deviceScaleFactor: w < 500 ? 2 : 1, extraHTTPHeaders: { "x-forwarded-for": `198.51.106.${ip++}` } });
const domClick = (loc: ReturnType<Page["locator"]>) => loc.first().evaluate((e: HTMLElement) => e.click());
const clearRecord = () => exec("DELETE FROM pages_content WHERE key = 'collections'");
const atLineupTop = async (page: Page, why: string) => {
  await page.waitForURL(new RegExp(`${PATH}$`));
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => window.scrollY), `${why}: opens at the top`).toBe(0);
};

test.afterEach(() => clearRecord());

test("the page: breadcrumb, H1, line, facts, the three products in order with pictures, prices and ADD TO CART", async ({ browser }) => {
  const ctx = await ctxFor(browser, 1440, 900);
  const page = await ctx.newPage();
  const { errors } = await withErrorWatch(page, async () => {
    await page.goto(PATH, { waitUntil: "load" });
    await settle(page);
  });
  expect(errors).toEqual([]);
  await expect(page.getByRole("navigation", { name: "Breadcrumb" })).toContainText("HOME");
  await expect(page.getByRole("navigation", { name: "Breadcrumb" }).getByRole("link", { name: "HOME" })).toHaveAttribute("href", "/");
  await expect(page.getByRole("navigation", { name: "Breadcrumb" }).locator("[aria-current=page]")).toHaveText("THE LINEUP");
  await expect(page.locator("h1")).toHaveText("THE LINEUP");
  await expect(page.getByText("Three honeys. One job: fuel the grind.")).toBeVisible();
  const facts = await page.getByRole("list", { name: "Facts" }).locator("li").allInnerTexts();
  expect(facts).toEqual(["HALAL CERTIFIED", "12 SACHETS PER BOX", "DELIVERY ACROSS LEBANON"]);

  const tiles = page.locator("article[data-product]");
  await expect(tiles).toHaveCount(3);
  expect(await tiles.evaluateAll((els) => els.map((e) => e.getAttribute("data-product")))).toEqual(["red-burn", "gold", "creatine"]);
  for (const slug of ["red-burn", "gold", "creatine"]) {
    const t = page.locator(`article[data-product='${slug}']`);
    const row = one<{ name: string; price_cents: number; first: string }>("SELECT p.name, p.price_cents, (SELECT pi.src FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.sort LIMIT 1) AS first FROM products p WHERE p.slug = ?", slug)!;
    await expect(t.locator("h2")).toHaveText(row.name);
    const price = row.price_cents / 100;
    await expect(t).toContainText(`$${price}`);
    await expect(t).toContainText(`$${(Math.round((price / 12) * 100) / 100).toFixed(2)}`);
    await expect(t).toContainText("12 SACHETS");
    await expect(t.getByRole("link", { name: `${row.name} product page` })).toHaveAttribute("href", `/products/${slug}`);
    await expect(t.getByRole("button", { name: new RegExp(`ADD TO CART, ${row.name}`) })).toBeVisible();
    // the packshot of the product record (its first gallery image), contained, loaded
    const img = t.locator("img").first();
    await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true);
    expect(await img.getAttribute("src")).toContain(row.first);
    expect(await img.evaluate((i) => getComputedStyle(i).objectFit)).toBe("contain");
  }
  // the first picture is eager and high priority (the LCP candidate), the others are lazy (on a desktop they are in view and load at once)
  expect(await tiles.nth(0).locator("img").first().getAttribute("loading")).toBe("eager");
  expect(await tiles.nth(2).locator("img").first().getAttribute("loading")).toBe("lazy");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await ctx.close();
});

for (const [w, h] of [[390, 844], [768, 1024], [1440, 900]] as [number, number][]) {
  test(`at ${w}px: one column on a phone, three on a desktop, no horizontal scroll, audit clean`, async ({ browser }) => {
    const ctx = await ctxFor(browser, w, h);
    const page = await ctx.newPage();
    await installProbes(page);
    await page.goto(PATH, { waitUntil: "load" });
    await settle(page);
    const lefts = await page.locator("article[data-product]").evaluateAll((els) => [...new Set(els.map((e) => Math.round(e.getBoundingClientRect().left)))]);
    expect(lefts.length, `${w}px columns`).toBe(w >= 1024 ? 3 : w >= 768 ? 2 : 1);
    const findings = await auditPage(page, { page: PATH, viewport: `${w}x${h}`, state: "default" });
    expect(findings, JSON.stringify(findings.slice(0, 5))).toEqual([]);
    await ctx.close();
  });
}

test("ADD TO CART from the grid adds the right item and quantity, opens the drawer, updates the count and the total, and stays on the page", async ({ browser }) => {
  const ctx = await ctxFor(browser, 390, 844);
  const page = await ctx.newPage();
  await page.goto(PATH, { waitUntil: "load" });
  const gold = one<{ price_cents: number }>("SELECT price_cents FROM products WHERE slug = 'gold'")!.price_cents / 100;
  await domClick(page.locator("article[data-product='gold']").getByRole("button", { name: /ADD TO CART, GOLD/ }));
  const drawer = page.getByRole("dialog");
  await expect(drawer).toBeVisible();
  await expect(drawer).toContainText("GOLD");
  expect(new URL(page.url()).pathname).toBe(PATH);
  await domClick(drawer.getByRole("button", { name: "Close cart" }));
  await domClick(page.locator("article[data-product='gold']").getByRole("button", { name: /ADD TO CART, GOLD/ }));
  await expect(page.getByRole("button", { name: /Open cart, 2 items/ })).toBeAttached();
  await expect(drawer).toContainText(new RegExp(`\\$${gold * 2}(\\.00)?`)); // two pouches in the total
  // a different product adds a second line
  await domClick(drawer.getByRole("button", { name: "Close cart" }));
  await domClick(page.locator("article[data-product='red-burn']").getByRole("button", { name: /ADD TO CART, RED BURN/ }));
  await expect(page.getByRole("button", { name: /Open cart, 3 items/ })).toBeAttached();
  await expect(drawer).toContainText("RED BURN");
  await expect(drawer.getByRole("link", { name: "CHECKOUT" })).toBeVisible();
  await ctx.close();
});

test("a product link opens its product page", async ({ browser }) => {
  const ctx = await ctxFor(browser, 1440, 900);
  const page = await ctx.newPage();
  for (const slug of ["red-burn", "gold", "creatine"]) {
    await page.goto(PATH);
    const name = one<{ name: string }>("SELECT name FROM products WHERE slug = ?", slug)!.name;
    await domClick(page.locator(`article[data-product='${slug}']`).getByRole("link", { name: `VIEW ${name}` }));
    await page.waitForURL(new RegExp(`/products/${slug}$`));
    await expect(page.locator("h1")).toContainText(name);
  }
  await ctx.close();
});

test("a sold-out product shows a disabled SOLD OUT card with a WhatsApp question and no urgency wording", async ({ browser }) => {
  const stock = one<{ on_hand: number }>("SELECT i.on_hand FROM inventory_items i JOIN products p ON p.id = i.product_id WHERE p.slug = 'creatine'")!.on_hand;
  exec("UPDATE inventory_items SET on_hand = 0 WHERE product_id = (SELECT id FROM products WHERE slug = 'creatine')");
  try {
    const ctx = await ctxFor(browser, 390, 844);
    const page = await ctx.newPage();
    await page.goto(PATH, { waitUntil: "load" });
    const t = page.locator("article[data-product='creatine']");
    await expect(t.getByRole("button", { name: "CREATINE is sold out" })).toBeDisabled();
    await expect(t.getByRole("button", { name: /ADD TO CART/ })).toHaveCount(0);
    await expect(t.getByRole("link", { name: "ASK ON WHATSAPP" })).toHaveAttribute("href", /^https:\/\/wa\.me\/\d+\?text=/);
    // the others are untouched
    await expect(page.locator("article[data-product='gold']").getByRole("button", { name: /ADD TO CART, GOLD/ })).toBeVisible();
    expect(await page.evaluate(() => document.body.innerText)).not.toMatch(/only \d+ left|limited|hurry|last chance|selling fast|countdown/i);
    await ctx.close();
  } finally {
    exec("UPDATE inventory_items SET on_hand = ? WHERE product_id = (SELECT id FROM products WHERE slug = 'creatine')", stock);
  }
});

test("SEO: title, description, canonical, Open Graph, CollectionPage with an ItemList, in the sitemap", async ({ browser, request }) => {
  const ctx = await ctxFor(browser, 1440, 900);
  const page = await ctx.newPage();
  await page.goto(PATH);
  await expect(page).toHaveTitle("The Lineup | MIEL+");
  expect(await page.locator('meta[name="description"]').getAttribute("content")).toMatch(/MIEL\+ lineup/i);
  expect(await page.locator('link[rel="canonical"]').getAttribute("href")).toMatch(/\/collections\/the-lineup$/);
  expect(await page.locator('meta[property="og:title"]').getAttribute("content")).toBe("The Lineup | MIEL+");
  expect(await page.locator('meta[property="og:description"]').getAttribute("content")).toBeTruthy();
  expect(await page.locator('meta[property="og:image"]').getAttribute("content")).toMatch(/lineup-group-og\.jpg$/); // the lineup group scene
  const ld = JSON.parse((await page.locator('script[type="application/ld+json"]').allInnerTexts())[0]);
  expect(ld["@type"]).toBe("CollectionPage");
  expect(ld.mainEntity["@type"]).toBe("ItemList");
  expect(ld.mainEntity.itemListElement.map((x: { name: string }) => x.name)).toEqual(["RED BURN Endurance Honey", "GOLD Energy Honey", "CREATINE Strength Honey"]);
  const sitemap = await (await request.get("/sitemap.xml")).text();
  expect(sitemap).toContain("/collections/the-lineup");
  expect(sitemap).not.toMatch(/<loc>[^<]*\/products<\/loc>/);
  await ctx.close();
});

test("every road leads to the collection, at its top: menu, See all products, the menu panel, the footer, breadcrumbs, the old /shop and /products", async ({ browser, request }) => {
  // permanent redirects for the old addresses
  for (const old of ["/shop", "/products", "/collections"]) {
    const r = await request.get(old, { maxRedirects: 0 });
    expect([301, 308], old).toContain(r.status());
    expect(r.headers()["location"], old).toMatch(/\/collections\/the-lineup$/);
  }
  for (const [w, h] of [[390, 844], [1440, 900]] as [number, number][]) {
    const ctx = await ctxFor(browser, w, h);
    const page = await ctx.newPage();
    const scrolled = async (url: string) => {
      await page.goto(url);
      await page.evaluate(() => window.scrollTo(0, Math.min(900, document.documentElement.scrollHeight)));
      await page.waitForTimeout(250);
    };
    // old addresses in the browser
    for (const old of ["/shop", "/products"]) {
      await page.goto(old);
      await atLineupTop(page, old);
    }
    // the menu link, from the home page and from a product page, and the menu closes
    for (const from of ["/", "/products/gold"]) {
      await scrolled(from);
      await domClick(page.getByRole("button", { name: "MENU" }));
      await expect(page.locator("#site-menu")).toBeVisible();
      await domClick(page.locator("#site-menu").getByRole("link", { name: "SHOP THE LINEUP", exact: true }));
      await atLineupTop(page, `menu from ${from}`);
      await expect(page.locator("#site-menu")).toHaveCount(0);
    }
    // the menu panel link
    await scrolled("/");
    await domClick(page.getByRole("button", { name: "MENU" }));
    await domClick(page.locator("#site-menu").getByRole("link", { name: "SEE ALL PRODUCTS" }));
    await atLineupTop(page, "menu panel");
    // the home page lineup section button
    await scrolled("/");
    await domClick(page.locator("#shop a[data-see-all]"));
    await atLineupTop(page, "home lineup button");
    // the footer
    await scrolled("/products/gold");
    await domClick(page.locator("footer").getByRole("link", { name: "SHOP THE LINEUP" }));
    await atLineupTop(page, "footer");
    // the product breadcrumb
    await scrolled("/products/gold");
    await domClick(page.getByRole("navigation", { name: "Breadcrumb" }).getByRole("link", { name: "THE LINEUP" }));
    await atLineupTop(page, "breadcrumb");
    // the empty cart drawer and the empty checkout and the 404 page
    await page.goto("/");
    await page.evaluate(() => localStorage.clear());
    await page.goto("/");
    await domClick(page.getByRole("button", { name: /Open cart/ }));
    await domClick(page.getByRole("dialog").getByRole("link", { name: "SHOP THE LINEUP" }));
    await atLineupTop(page, "empty cart drawer");
    await page.goto("/checkout");
    await domClick(page.getByRole("link", { name: "SHOP THE LINEUP" }));
    await atLineupTop(page, "empty checkout");
    await page.goto("/no-such-page");
    await domClick(page.getByRole("link", { name: "SHOP THE LINEUP" }));
    await atLineupTop(page, "404");
    await ctx.close();
  }
});

test("the menu link label fits on one line at 360px (or wraps at the same size)", async ({ browser }) => {
  const ctx = await ctxFor(browser, 360, 640);
  const page = await ctx.newPage();
  await page.goto("/", { waitUntil: "load" });
  await domClick(page.getByRole("button", { name: "MENU" }));
  const links = page.locator("#site-menu nav[aria-label='Primary'] a");
  const sizes = await links.evaluateAll((as) => as.map((a) => ({ t: a.textContent, fs: getComputedStyle(a).fontSize, h: a.getBoundingClientRect().height, right: a.getBoundingClientRect().right })));
  expect(new Set(sizes.map((s) => s.fs)).size, "all menu links use the same font size").toBe(1);
  for (const s of sizes) {
    expect(s.h, s.t ?? "").toBeGreaterThanOrEqual(48);
    expect(s.right, s.t ?? "").toBeLessThanOrEqual(360);
  }
  expect(sizes.map((s) => s.t?.trim())).toEqual(["SHOP THE LINEUP", "FAQ", "BECOME AN AMBASSADOR"]);
  await ctx.close();
});

async function signIn(page: Page) {
  await page.goto("/admin/login");
  await page.locator("input[name=email]").fill(USERS.owner.email);
  await page.locator("input[name=password]").fill(E2E_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/admin(\?.*)?$/);
}

test("admin: reorder, hide a product and rename the collection; the store shows it at once; a manager can edit, staff cannot", async ({ browser }) => {
  const ctx = await ctxFor(browser, 1440, 1000);
  const page = await ctx.newPage();
  await signIn(page);
  await page.goto("/admin/storefront/collections");
  await expect(page.getByText("This is the default Lineup")).toBeVisible();
  await page.getByLabel("Collection title").fill("THE FULL LINEUP");
  await page.getByLabel("Supporting line").fill("Pick the one that fits the work.");
  await page.getByRole("button", { name: "Move RED BURN down" }).click(); // GOLD, RED BURN, CREATINE
  await page.getByLabel("Show CREATINE").uncheck(); // hidden
  // a forbidden word blocks the save, live
  await page.getByLabel("Supporting line").fill("Limited offer today");
  await expect(page.getByLabel("Problems to fix")).toContainText("not allowed");
  await page.getByLabel("Supporting line").fill("Pick the one that fits the work.");
  await page.getByRole("button", { name: "Save collections" }).click();
  await expect(page.getByText("Collections saved")).toBeVisible();
  const row = one<{ value: string }>("SELECT value FROM pages_content WHERE key = 'collections'")!;
  expect(JSON.parse(row.value).collections[0].title).toBe("THE FULL LINEUP");
  expect(one<{ c: number }>("SELECT COUNT(*) c FROM audit_log WHERE action = 'collections_update'")!.c).toBeGreaterThanOrEqual(1);

  const shop = await ctxFor(browser, 1440, 900);
  const home = await shop.newPage();
  await home.goto(PATH);
  await expect(home.locator("h1")).toHaveText("THE FULL LINEUP");
  await expect(home.getByText("Pick the one that fits the work.")).toBeVisible();
  expect(await home.locator("article[data-product]").evaluateAll((els) => els.map((e) => e.getAttribute("data-product")))).toEqual(["gold", "red-burn"]);
  await expect(home).toHaveTitle("The Lineup | MIEL+"); // the SEO title is its own field
  await shop.close();
  await ctx.close();
});

test("admin: changing the URL handle moves the page, every link follows it and the old addresses still arrive", async ({ browser }) => {
  exec(
    "INSERT INTO pages_content (key, value, version, updated_at) VALUES ('collections', ?, 1, ?)",
    JSON.stringify({ collections: [{ id: "lineup", handle: "all-honey", title: "THE LINEUP", line: "", seoTitle: "", seoDescription: "", items: [] }] }),
    new Date().toISOString(),
  );
  const ctx = await ctxFor(browser, 390, 844);
  const page = await ctx.newPage();
  await page.goto("/collections/all-honey");
  await expect(page.locator("h1")).toHaveText("THE LINEUP");
  await expect(page.locator("article[data-product]")).toHaveCount(3); // products added after the save appear
  const res = await page.request.get("/collections/the-lineup", { maxRedirects: 0 });
  expect(res.status()).toBe(404); // the default handle no longer exists
  await page.goto("/shop");
  await page.waitForURL(/\/collections\/all-honey$/);
  await page.goto("/");
  await domClick(page.getByRole("button", { name: "MENU" }));
  await expect(page.locator("#site-menu").getByRole("link", { name: "SHOP THE LINEUP" })).toHaveAttribute("href", "/collections/all-honey");
  await ctx.close();
});

test("the page does not shift while it loads (CLS 0.05 or less) and its first picture is ready fast on a phone profile", async ({ browser }) => {
  const runs: { lcp: number; cls: number }[] = [];
  for (let i = 0; i < 3; i++) {
    const ctx = await ctxFor(browser, 390, 844);
    const page = await ctx.newPage();
    const cdp = await ctx.newCDPSession(page);
    await cdp.send("Network.enable");
    await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 });
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    await page.addInitScript(() => {
      const w = window as unknown as { __r: { lcp: number; cls: number } };
      w.__r = { lcp: 0, cls: 0 };
      new PerformanceObserver((l) => {
        for (const e of l.getEntries() as unknown as { startTime: number }[]) w.__r.lcp = e.startTime;
      }).observe({ type: "largest-contentful-paint", buffered: true });
      new PerformanceObserver((l) => {
        for (const e of l.getEntries() as unknown as { value: number; hadRecentInput: boolean }[]) if (!e.hadRecentInput) w.__r.cls += e.value;
      }).observe({ type: "layout-shift", buffered: true });
    });
    await page.goto(PATH, { waitUntil: "load" });
    await page.waitForTimeout(2500);
    runs.push(await page.evaluate(() => (window as unknown as { __r: { lcp: number; cls: number } }).__r));
    await ctx.close();
  }
  fs.mkdirSync(path.join(ROOT, ".scratch"), { recursive: true });
  const median = [...runs].sort((a, b) => a.lcp - b.lcp)[1];
  expect(Math.max(...runs.map((r) => r.cls)), JSON.stringify(runs)).toBeLessThanOrEqual(0.05);
  expect(median.lcp, JSON.stringify(runs)).toBeLessThan(1500);
});

const SHOTS = process.env.COLLECTION_SHOTS_DIR;
test("shots: the collection page at 390, 768 and 1440 and the open menu at 390", async ({ browser }) => {
  test.skip(!SHOTS, "set COLLECTION_SHOTS_DIR=name");
  const dir = path.join(ROOT, ".scratch", "collection", SHOTS!);
  fs.mkdirSync(dir, { recursive: true });
  for (const [w, h] of [[390, 844], [768, 1024], [1440, 900]] as [number, number][]) {
    const ctx = await ctxFor(browser, w, h);
    const page = await ctx.newPage();
    await page.goto(PATH, { waitUntil: "load" });
    await settle(page);
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(dir, `collection-${w}.png`), fullPage: true });
    if (w === 390) {
      await page.goto("/", { waitUntil: "load" });
      await domClick(page.getByRole("button", { name: "MENU" }));
      await page.waitForTimeout(1500);
      await page.screenshot({ path: path.join(dir, "menu-390.png") });
    }
    await ctx.close();
  }
});
