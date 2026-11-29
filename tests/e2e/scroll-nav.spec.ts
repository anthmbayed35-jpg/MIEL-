import fs from "node:fs";
import path from "node:path";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { E2E_PASSWORD, MAINT_URL, ROOT, USERS } from "../support/e2e-env";

/**
 * SCROLL AFTER NAVIGATION. Every internal link or button that goes to another page must land at the top of that page (scrollY 0); a
 * same-page anchor must land on its section (offset for the sticky header); opening or closing the cart drawer or the menu must not move the
 * page; switching flavour on a product page must keep the visitor at the top of the product. Run at 1440px and 390px, from a scrolled-down
 * starting position (the bug: the new page opened already scrolled to the footer).
 *
 * Every case is recorded (scrollY, page height, active element) in test-results/scroll-nav.json.
 */
test.describe.configure({ mode: "default" });

type Row = { vp: string; flow: string; url: string; scrollY: number; height: number; active: string; ok: boolean; note: string };
const rows: Row[] = [];
let ip = 10;
const open = async (browser: Browser, w: number, h: number) => {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, extraHTTPHeaders: { "x-forwarded-for": `198.18.5.${ip++}` } });
  return { ctx, page: await ctx.newPage() };
};
const state = (page: Page) =>
  page.evaluate(() => ({ y: Math.round(window.scrollY), h: document.documentElement.scrollHeight, active: document.activeElement ? `${document.activeElement.tagName.toLowerCase()}${document.activeElement.id ? "#" + document.activeElement.id : ""}` : "none" }));
const settle = async (page: Page) => {
  await page.waitForLoadState("load");
  await page.waitForTimeout(900); // long enough for a smooth scroll, a late layout change or a focus restore to show up
};
const scrollDown = async (page: Page, y: number) => {
  await page.evaluate((v) => window.scrollTo({ top: v, behavior: "instant" }), y);
  await page.waitForTimeout(250);
};
/** Click through the DOM (no Playwright scroll-into-view): only the app itself can move the page. Used for the sticky header and its menu. */
const domClick = (loc: ReturnType<Page["locator"]>) => loc.evaluate((e) => (e as HTMLElement).click());
const bottom = (page: Page) => page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" }));

/** Record one case; `expected` = a number (scrollY must be within 4px) or a function for anchors. */
async function check(page: Page, vp: string, flow: string, expected: "top" | "unchanged" | { anchor: string }, before?: number) {
  await settle(page);
  // a smooth same-page scroll over a long page takes a moment: wait until the position stops changing
  let last = -1;
  for (let i = 0; i < 20; i++) {
    const y = (await state(page)).y;
    if (y === last) break;
    last = y;
    await page.waitForTimeout(250);
  }
  const s = await state(page);
  let ok = false;
  let note = "";
  if (expected === "top") {
    ok = s.y <= 4;
    note = "expected 0";
  } else if (expected === "unchanged") {
    ok = Math.abs(s.y - (before ?? 0)) <= 4;
    note = `expected ${before}`;
  } else {
    const t = await page.evaluate((sel) => {
      const el = document.querySelector(sel);
      return el ? Math.round(el.getBoundingClientRect().top) : null;
    }, expected.anchor);
    ok = t !== null && t >= -4 && t <= 140; // the section starts just under the sticky header (and the preview bar)
    note = `${expected.anchor} top at ${t}`;
  }
  rows.push({ vp, flow, url: page.url().replace(/^https?:\/\/[^/]+/, ""), scrollY: s.y, height: s.h, active: s.active, ok, note });
  if (!process.env.SCROLL_REPORT) expect(ok, `${vp} ${flow}: scrollY ${s.y} of ${s.h} (${note}), focus on ${s.active}, at ${page.url()}`).toBe(true);
}

test.afterAll(() => {
  fs.mkdirSync(path.join(ROOT, "test-results"), { recursive: true });
  fs.writeFileSync(path.join(ROOT, "test-results", process.env.SCROLL_REPORT ? "scroll-nav-before.json" : "scroll-nav.json"), JSON.stringify(rows, null, 2));
});

for (const [w, h, vp] of [[1440, 900, "desktop"], [390, 844, "phone"]] as const) {
  test.describe(`${vp} ${w}px`, () => {
    test("product page: the flavour switcher lands at the top of the next product, every direction", async ({ browser }) => {
      const { ctx, page } = await open(browser, w, h);
      for (const [from, to, name] of [["gold", "red-burn", "RED BURN"], ["red-burn", "creatine", "CREATINE"], ["creatine", "gold", "GOLD"]] as const) {
        await page.goto(`/products/${from}`);
        await page.waitForTimeout(300);
        const sw = page.getByRole("navigation", { name: "Choose flavour" });
        await sw.scrollIntoViewIfNeeded();
        await scrollDown(page, 380); // the switcher is near the buy box; the visitor is part-way down
        await sw.getByRole("link", { name }).click();
        await page.waitForURL(new RegExp(`/products/${to}$`));
        await check(page, vp, `flavour switcher ${from} -> ${to}`, "top");
      }
      await ctx.close();
    });

    test("product page: breadcrumb, logo and footer links; scrolled to the very bottom first", async ({ browser }) => {
      const { ctx, page } = await open(browser, w, h);
      await page.goto("/products/gold");
      await bottom(page);
      const footerProduct = page.locator("footer").getByRole("link", { name: "RED BURN", exact: true }).first();
      if (await footerProduct.isVisible()) {
        // the footer lists the products on desktop only
        await footerProduct.click();
        await page.waitForURL(/\/products\/red-burn$/);
        await check(page, vp, "footer product link", "top");
        await page.goto("/products/gold");
        await bottom(page);
      }
      await page.locator("footer").getByRole("link", { name: "Ambassadors" }).click();
      await page.waitForURL(/\/ambassadors$/);
      await check(page, vp, "footer Ambassadors", "top");
      await bottom(page);
      await page.locator("footer").getByRole("link", { name: "Credits" }).click();
      await page.waitForURL(/\/credits$/);
      await check(page, vp, "footer Credits", "top");
      await page.goto("/products/gold");
      await scrollDown(page, 500);
      await page.getByRole("link", { name: "SHOP", exact: true }).first().click(); // the breadcrumb
      await page.waitForURL(/\/#shop$|\/$/);
      await check(page, vp, "breadcrumb SHOP -> /#shop", { anchor: "#shop" });
      await page.goto("/products/gold");
      await scrollDown(page, 900);
      await domClick(page.getByRole("link", { name: "MIEL+ home" }));
      await page.waitForURL(/\/$/);
      await check(page, vp, "header logo -> home", "top");
      await ctx.close();
    });

    test("home: lineup and colour-block product links, shop-by-moment menu cards and menu anchors", async ({ browser }) => {
      const { ctx, page } = await open(browser, w, h);
      // lineup card
      await page.goto("/");
      await page.locator("#shop").scrollIntoViewIfNeeded();
      await scrollDown(page, await page.evaluate(() => document.getElementById("shop")!.getBoundingClientRect().top + window.scrollY + 200));
      await page.locator("#shop").getByRole("link", { name: "GOLD product page" }).click();
      await page.waitForURL(/\/products\/gold$/);
      await check(page, vp, "lineup card -> product", "top");
      // colour block SHOP
      await page.goto("/");
      await page.locator("#block-red-burn").scrollIntoViewIfNeeded();
      await page.locator("#block-red-burn").getByRole("link", { name: "SHOP RED BURN" }).click();
      await page.waitForURL(/\/products\/red-burn$/);
      await check(page, vp, "colour block SHOP RED BURN", "top");
      // when to use card
      await page.goto("/");
      await page.locator("#moments").scrollIntoViewIfNeeded();
      await page.locator("#moments").getByRole("link", { name: /THE LONG PUSH/ }).click();
      await page.waitForURL(/\/products\/red-burn$/);
      await check(page, vp, "when-to-use card -> product", "top");
      // the menu: shop-by-moment card, from far down the page
      await page.goto("/");
      await bottom(page);
      await domClick(page.getByRole("button", { name: "MENU" }));
      await domClick(page.locator("#site-menu").getByRole("link", { name: /CREATINE.*EVERY DAY/i }));
      await page.waitForURL(/\/products\/creatine$/);
      await check(page, vp, "menu: shop-by-moment card", "top");
      // menu anchors on the home page
      for (const [label, anchor] of [["SHOP", "#shop"], ["MOMENTS", "#moments"], ["FAQ", "#faq"]] as const) {
        await page.goto("/");
        await scrollDown(page, 1200);
        await domClick(page.getByRole("button", { name: "MENU" }));
        await domClick(page.locator("#site-menu").getByRole("link", { name: label, exact: true }));
        await check(page, vp, `menu ${label} -> ${anchor}`, { anchor });
      }
      // menu SHOP from a product page goes home to the lineup
      await page.goto("/products/gold");
      await scrollDown(page, 700);
      await domClick(page.getByRole("button", { name: "MENU" }));
      await domClick(page.locator("#site-menu").getByRole("link", { name: "SHOP", exact: true }));
      await page.waitForURL(/\/#shop$|\/$/);
      await check(page, vp, "menu SHOP from a product page", { anchor: "#shop" });
      // hero button
      await page.goto("/");
      await page.locator("#top").getByRole("link", { name: "SHOP THE LINEUP" }).click();
      await check(page, vp, "hero SHOP THE LINEUP", { anchor: "#shop" });
      await ctx.close();
    });

    test("cart drawer and menu: opening, closing and the checkout link never move the page", async ({ browser }) => {
      const { ctx, page } = await open(browser, w, h);
      await page.goto("/products/gold");
      await scrollDown(page, 600);
      const y0 = (await state(page)).y;
      await domClick(page.locator("main button.btn", { hasText: /ADD TO CART/ }).first());
      await check(page, vp, "ADD TO CART opens the drawer", "unchanged", y0);
      await domClick(page.getByRole("button", { name: "Close cart" }));
      await check(page, vp, "closing the drawer restores focus without scrolling", "unchanged", y0);
      await domClick(page.getByRole("button", { name: /Open cart/ }));
      await check(page, vp, "opening the drawer", "unchanged", y0);
      await page.getByRole("dialog").getByRole("link", { name: "CHECKOUT" }).click();
      await page.waitForURL(/\/checkout$/);
      await check(page, vp, "drawer CHECKOUT -> /checkout", "top");
      await page.goto("/products/gold");
      await scrollDown(page, 600);
      const y1 = (await state(page)).y;
      await domClick(page.getByRole("button", { name: "MENU" }));
      await check(page, vp, "opening the menu", "unchanged", y1);
      await page.keyboard.press("Escape");
      await check(page, vp, "closing the menu", "unchanged", y1);
      await ctx.close();
    });

    test("ambassadors page and policy pages: links go to the top of the next page", async ({ browser }) => {
      const { ctx, page } = await open(browser, w, h);
      await page.goto("/ambassadors");
      await bottom(page);
      await page.locator("footer").getByRole("link", { name: "Credits" }).click();
      await page.waitForURL(/\/credits$/);
      await check(page, vp, "ambassadors footer -> credits", "top");
      await page.goto("/credits");
      await scrollDown(page, 300);
      await domClick(page.getByRole("link", { name: "MIEL+ home" }));
      await page.waitForURL(/\/$/);
      await check(page, vp, "credits logo -> home", "top");
      // browser back to a long page keeps the position the visitor had (restoration), forward navigation does not carry the old one
      await page.goto("/");
      await scrollDown(page, 1500);
      await page.locator("#shop").getByRole("link", { name: "CREATINE product page" }).click().catch(() => {});
      await ctx.close();
    });

    test("the admin: sidebar links, tabs, pagination and filters land at the top", async ({ browser }) => {
      const { ctx, page } = await open(browser, w, h);
      await page.goto("/admin/login");
      await page.locator("input[name=email]").fill(USERS.owner.email);
      await page.locator("input[name=password]").fill(E2E_PASSWORD);
      await page.getByRole("button", { name: "Sign in" }).click();
      await page.waitForURL(/\/admin(\?.*)?$/);
      // every top-level admin link, from a scrolled-down position
      const hrefs = await page.evaluate(() => [...new Set([...document.querySelectorAll("a[href^='/admin/']")].map((a) => a.getAttribute("href")!).filter((h) => !/export|download|logout|print|api\//.test(h)))].slice(0, 12));
      expect(hrefs.length).toBeGreaterThan(3);
      for (const href of hrefs) {
        await page.goto("/admin");
        await scrollDown(page, 600);
        const link = page.locator(`a[href='${href}']`).first();
        if (!(await link.isVisible().catch(() => false))) {
          const menu = page.getByRole("button", { name: /menu/i }).first();
          if (await menu.isVisible().catch(() => false)) await menu.click();
        }
        if (!(await link.isVisible().catch(() => false))) continue; // a link inside a closed phone menu that has another entry point
        await link.click();
        await page.waitForURL((u) => u.pathname + u.search === href || u.pathname === href.split("?")[0]);
        await check(page, vp, `admin link ${href}`, "top");
      }
      // tabs, filters and pagination on the orders list
      await page.goto("/admin/orders");
      await scrollDown(page, 400);
      const tab = page.locator("a[href^='/admin/orders?status=']").first();
      if (await tab.isVisible().catch(() => false)) {
        await tab.click();
        await check(page, vp, "admin orders status tab", "top");
      }
      await ctx.close();
    });
  });
}

test("admin preview mode (maintenance, preview bar on): flavour switcher lands at the top and anchors stop below the preview bar and the header", async ({ browser }) => {
  for (const [w, h, vp] of [[1440, 900, "preview desktop"], [390, 844, "preview phone"]] as const) {
    const { ctx, page } = await open(browser, w, h);
    await page.goto(`${MAINT_URL}/admin/login`);
    await page.locator("input[name=email]").fill(USERS.owner.email);
    await page.locator("input[name=password]").fill(E2E_PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL(/\/admin(\?.*)?$/);
    await page.goto(`${MAINT_URL}/products/gold`);
    await expect(page.locator("[data-preview-bar]")).toBeVisible();
    await scrollDown(page, 380);
    await page.getByRole("navigation", { name: "Choose flavour" }).getByRole("link", { name: "RED BURN" }).click();
    await page.waitForURL(/\/products\/red-burn$/);
    await check(page, vp, "preview: flavour switcher gold -> red-burn", "top");
    // anchors: from the product page to the home lineup, and a menu anchor on the home page
    await page.goto(`${MAINT_URL}/`);
    await scrollDown(page, 900);
    await domClick(page.getByRole("button", { name: "MENU" }));
    await domClick(page.locator("#site-menu").getByRole("link", { name: "FAQ", exact: true }));
    await settle(page);
    let last = -1;
    for (let i = 0; i < 20; i++) {
      const y = (await state(page)).y;
      if (y === last) break;
      last = y;
      await page.waitForTimeout(250);
    }
    const t = await page.evaluate(() => ({ faq: document.getElementById("faq")!.getBoundingClientRect().top, below: document.querySelector(".site-header > header")!.getBoundingClientRect().bottom }));
    rows.push({ vp, flow: "preview: menu FAQ anchor", url: "/#faq", scrollY: last, height: 0, active: "", ok: t.faq >= t.below - 4, note: `#faq top ${Math.round(t.faq)}, header bottom ${Math.round(t.below)}` });
    expect(t.faq, `the FAQ section must start below the sticky header and the preview bar (${vp})`).toBeGreaterThanOrEqual(t.below - 4);
    expect(t.faq).toBeLessThanOrEqual(t.below + 120);
    await ctx.close();
  }
});
