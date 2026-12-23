import fs from "node:fs";
import path from "node:path";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { COPY_OFF_URL, ROOT } from "../support/e2e-env";
import { exec, stockOf } from "../support/e2e-db";
import { layoutReport, scrollThrough } from "../support/layout-health";
import { saveThreeSlides } from "../support/hero-three";

/**
 * THE HOMEPAGE (codenutra / hnyplus / venturi-labs structure): the section order from config/homepage.ts, the floating pill header, the hero
 * with the fanned pouches, the acid ticker, the lineup carousel, the three colour blocks, ingredients, when to use, the honey band, the
 * comparison, the hidden-until-real social proof sections, the FAQ, the closing band, the footer and the phone mini cart bar. Also: nothing scarce,
 * and COPY_CLAIMS=off renders a clean page. Screenshots (full page at 390, 768 and 1440) go to ./qa-screenshots/homepage-after.
 */
test.describe.configure({ mode: "default" });
const SHOTS = path.join(ROOT, "qa-screenshots", "homepage-after");
fs.mkdirSync(SHOTS, { recursive: true });

let ip = 40;
const open = async (browser: Browser, w: number, h: number) => {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, extraHTTPHeaders: { "x-forwarded-for": `198.18.3.${ip++}` } });
  return { ctx, page: await ctx.newPage() };
};
const sections = (page: Page) => page.locator("main > [data-section]").evaluateAll((els) => els.map((e) => e.getAttribute("data-section")));
const ORDER = ["hero", "ticker", "lineup", "blocks", "honey", "compare", "faq"];

let stock0 = 0;
test.beforeAll(() => {
  stock0 = stockOf("red-burn");
});
test.afterAll(() => {
  exec("UPDATE inventory_items SET on_hand = ? WHERE product_id = (SELECT id FROM products WHERE slug = 'red-burn')", stock0);
});

test("sections render in the agreed order; the social proof sections are NOT on the page", async ({ browser }) => {
  const { ctx, page } = await open(browser, 1440, 900);
  await page.goto("/");
  expect(await sections(page)).toEqual(ORDER);
  for (const id of ["#top", ".ticker", "#shop", "#blocks", "#honey", "#compare", "#faq"]) await expect(page.locator(id), id).toHaveCount(1);
  // switched off: not rendered anywhere (the components stay in the code base)
  for (const id of ["#ingredients", "#moments", "#closing"]) await expect(page.locator(id), id).toHaveCount(0);
  await expect(page.getByText(/WHAT GOES\s*IN|PICK YOUR\s*MOMENT|WHEN TO USE/i)).toHaveCount(0);
  // the page ends with the FAQ, then the footer
  expect(await page.evaluate(() => { const main = document.querySelector("main")!; const last = main.lastElementChild!; return last.getAttribute("data-section"); })).toBe("faq");
  expect(await page.evaluate(() => document.querySelector("main")!.nextElementSibling?.tagName.toLowerCase())).not.toBe(undefined);
  // shipped disabled, and hidden until real: nothing of them is on the page
  for (const id of ["#expert", "#reviews", "#athletes", "#gallery", "#trusted", "#founder"]) await expect(page.locator(id), id).toHaveCount(0);
  await expect(page.getByText(/BACKED BY|PEOPLE WHO TRAIN|FUELED BY YOU|TRUSTED BY|THE FOUNDER|HI, I'M/)).toHaveCount(0);
  // no invented proof anywhere
  const text = await page.evaluate(() => document.body.innerText);
  expect(text).not.toMatch(/★|\b\d[\d,.]*\s*(\+\s*)?(reviews?|ratings?|customers|athletes|sold|orders)\b|as seen|featured in|press/i);
  await ctx.close();
});

test("announcement strip (34px on a phone, no offer) and the floating pill header with menu, logo and cart", async ({ browser }) => {
  const { ctx, page } = await open(browser, 390, 844);
  await page.goto("/");
  const strip = page.locator("[data-announcement-strip]");
  await expect(strip).toHaveText("FUEL THE GRIND · DELIVERY ACROSS LEBANON · HALAL CERTIFIED");
  expect(Math.round((await strip.boundingBox())!.height)).toBe(34);
  const header = page.locator(".site-header > header");
  const hb = (await header.boundingBox())!;
  expect(Math.round(hb.height)).toBe(52);
  expect(hb.x, "margin from the screen edge").toBeGreaterThanOrEqual(8);
  expect(390 - (hb.x + hb.width), "margin from the right edge").toBeGreaterThanOrEqual(8);
  expect(Number.parseFloat(await header.evaluate((e) => getComputedStyle(e).borderTopLeftRadius)), "pill-shaped").toBeGreaterThanOrEqual(28);
  expect(await header.evaluate((e) => getComputedStyle(e).backdropFilter)).toContain("blur");
  // menu left, logo middle, cart right
  const menu = header.getByRole("button", { name: "MENU" });
  const logo = header.getByRole("link", { name: "MIEL+ home" });
  const cart = header.getByRole("button", { name: /Open cart/ });
  const [mb, lb, cb] = [await menu.boundingBox(), await logo.boundingBox(), await cart.boundingBox()];
  expect(mb!.x).toBeLessThan(lb!.x);
  expect(lb!.x).toBeLessThan(cb!.x);
  for (const b of [mb!, cb!]) expect(b.height).toBeGreaterThanOrEqual(47.5);
  await menu.click();
  const panel = page.locator("#site-menu");
  await expect(panel).toBeVisible();
  for (const n of ["SHOP THE LINEUP", "FAQ"]) await expect(panel.getByRole("link", { name: n, exact: true })).toBeVisible();
  await expect(panel.getByRole("link", { name: "MOMENTS", exact: true })).toHaveCount(0); // that section is gone
  await expect(panel.getByText("THE LINEUP", { exact: true })).toBeVisible();
  for (const [name, cue] of [["RED BURN", "ENDURANCE HONEY"], ["GOLD", "ENERGY HONEY"], ["CREATINE", "STRENGTH HONEY"]]) await expect(panel.getByRole("link", { name: new RegExp(`${name}.*${cue}`, "i") }), name).toBeVisible();
  for (const l of await panel.getByRole("link").all()) expect((await l.boundingBox())!.height, "tap target").toBeGreaterThanOrEqual(47.5);
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  // the pill stays in view while scrolling
  await page.mouse.wheel(0, 1500);
  await page.waitForTimeout(300);
  expect((await header.boundingBox())!.y).toBeGreaterThanOrEqual(0);
  expect((await header.boundingBox())!.y).toBeLessThan(30);
  await ctx.close();
});

test("desktop: the pill, the menu and the slide-out cart drawer with line items, subtotal, delivery note and checkout", async ({ browser }) => {
  const { ctx, page } = await open(browser, 1440, 900);
  await page.goto("/");
  await page.locator("#shop").getByRole("button", { name: /ADD TO CART.*RED BURN/ }).click();
  const drawer = page.getByRole("dialog");
  await expect(drawer).toBeVisible();
  await expect(drawer).toContainText("RED BURN");
  await expect(drawer).toContainText(/Delivery \$5 across Lebanon/);
  await expect(drawer.getByRole("link", { name: "CHECKOUT" })).toBeVisible();
  await ctx.close();
});

test("hero slideshow: giant headline, one pill button, tilted carton, arrows, dots; the ticker peeks at the bottom edge", async ({ browser }) => {
  saveThreeSlides();
  const { ctx, page } = await open(browser, 390, 844);
  await page.goto("/");
  const hero = page.locator("#top");
  await expect(hero).toHaveAttribute("aria-roledescription", "carousel");
  await expect(hero.locator("h1")).toContainText(/RED BURN/i);
  const size = await hero.locator("h1 .hs-line").first().evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
  expect(size).toBeGreaterThanOrEqual(30);
  const btn = hero.locator(".hs-slide[data-active] a.btn");
  await expect(btn).toHaveCount(1);
  await expect(btn).toHaveText("SHOP RED BURN");
  const bb = (await btn.boundingBox())!;
  expect(bb.height).toBeGreaterThanOrEqual(47.5);
  expect(Number.parseFloat(await btn.evaluate((e) => getComputedStyle(e).borderTopLeftRadius))).toBeGreaterThanOrEqual(28); // pill
  const tilt = await hero.locator(".hs-slide[data-active] .hs-main").first().evaluate((e) => getComputedStyle(e).transform);
  expect(tilt).not.toBe("none");
  for (const name of ["Previous slide", "Next slide"]) expect((await hero.getByRole("button", { name }).boundingBox())!.width).toBeGreaterThanOrEqual(48);
  // about 78% of the screen, so the ticker peeks in the first screen
  const box = (await hero.boundingBox())!;
  expect(box.height).toBeGreaterThanOrEqual(540);
  expect(box.y + box.height, "hero ends inside the first screen").toBeLessThan(844 - 12);
  const tickerTop = (await page.locator(".ticker").boundingBox())!.y;
  expect(tickerTop, "the ticker peeks in the first screen").toBeLessThan(844 - 12);
  // the pill button goes to the product page
  await btn.click();
  await expect(page).toHaveURL(/red-burn$/);
  await ctx.close();
  exec("DELETE FROM pages_content WHERE key = 'hero_slides'");
});

test("ticker: acid band, confirmed facts only, pauses on hover", async ({ browser }) => {
  const { ctx, page } = await open(browser, 1440, 900);
  await page.goto("/");
  const t = page.locator(".ticker");
  await expect(t).toHaveCSS("background-color", "rgb(218, 252, 105)");
  for (const f of ["ENDURANCE HONEY", "ENERGY HONEY", "STRENGTH HONEY", "FUEL THE GRIND", "100% REAL HONEY", "HALAL CERTIFIED"]) await expect(t.getByText(f).first()).toBeAttached();
  await t.hover();
  await expect(page.locator(".ticker-track")).toHaveCSS("animation-play-state", "paused");
  await ctx.close();
});

test("lineup on a phone: a snap carousel with the next card peeking, keyboard, price and ADD TO CART reachable within 900px of scrolling", async ({ browser }) => {
  const { ctx, page } = await open(browser, 390, 844);
  await page.goto("/");
  await expect(page.locator("#shop h2")).toContainText(/THREE WAYS\s*TO FUEL/i);
  const track = page.locator("#shop ul[aria-roledescription='carousel']");
  await expect(track).toBeVisible();
  expect(await track.evaluate((e) => getComputedStyle(e).scrollSnapType)).toContain("x");
  const cards = track.locator("> li");
  await expect(cards).toHaveCount(3);
  await expect(cards.nth(0)).toContainText("RED BURN");
  await expect(cards.nth(1)).toContainText("GOLD");
  await expect(cards.nth(2)).toContainText("CREATINE");
  // the next card peeks at the right edge
  const second = (await cards.nth(1).boundingBox())!;
  expect(second.x).toBeLessThan(390 - 10);
  expect(second.x).toBeGreaterThan(300);
  // price, per sachet, 12 SACHETS and a black pill ADD TO CART on the first card
  const first = cards.nth(0);
  const txt = await first.innerText();
  const pouch = Number(txt.match(/\$(\d+(?:\.\d+)?)\s*per box/i)![1]);
  expect(Number(txt.match(/\$(\d+\.\d\d)\s*per sachet/i)![1])).toBeCloseTo(Math.round((pouch / 12) * 100) / 100, 2);
  expect(txt).toMatch(/12 SACHETS/i);
  const add = first.getByRole("button", { name: /ADD TO CART.*RED BURN/ });
  await expect(add).toHaveCSS("background-color", "rgb(20, 18, 15)");
  expect(Number.parseFloat(await add.evaluate((e) => getComputedStyle(e).borderTopLeftRadius))).toBeGreaterThanOrEqual(28);
  const y = await add.evaluate((e) => e.getBoundingClientRect().top + window.scrollY);
  expect(y, "ADD TO CART is within the first 900px of phone scrolling (plus the screen height)").toBeLessThanOrEqual(900 + 844);
  // the arrow keys move the carousel
  await track.focus();
  const before = await track.evaluate((e) => e.scrollLeft);
  await page.keyboard.press("ArrowRight");
  await expect.poll(() => track.evaluate((e) => e.scrollLeft)).toBeGreaterThan(before + 50);
  const mid = await track.evaluate((e) => e.scrollLeft);
  await page.keyboard.press("ArrowLeft");
  await expect.poll(() => track.evaluate((e) => e.scrollLeft)).toBeLessThan(mid);
  await add.click();
  await expect(page.getByRole("button", { name: /Open cart, 1 items/ })).toBeAttached();
  await ctx.close();
});

test("lineup on desktop: three equal columns; badges and accordions with approved copy only; no BUILD YOUR BOX without a bundle", async ({ browser }) => {
  const { ctx, page } = await open(browser, 1440, 900);
  await page.goto("/");
  const cards = page.locator("#shop ul[aria-roledescription='carousel'] > li");
  const boxes = await Promise.all([0, 1, 2].map((i) => cards.nth(i).boundingBox()));
  expect(Math.abs(boxes[0]!.y - boxes[1]!.y)).toBeLessThan(2);
  expect(Math.abs(boxes[1]!.y - boxes[2]!.y)).toBeLessThan(2);
  expect(Math.abs(boxes[0]!.width - boxes[2]!.width)).toBeLessThan(2);
  expect(boxes[0]!.x).toBeLessThan(boxes[1]!.x);
  // each card: a full-bleed picture with a thin line in the flavour colour under it
  const bg = await Promise.all([0, 1, 2].map((i) => cards.nth(i).locator("[data-card-accent]").evaluate((e) => getComputedStyle(e).backgroundColor)));
  expect(bg).toEqual(["rgb(184, 20, 62)", "rgb(245, 180, 0)", "rgb(77, 163, 255)"]);
  // four round badges
  const badges = page.locator("#shop ul[aria-label='Facts'] > li");
  await expect(badges).toHaveCount(4);
  for (const [i, t] of ["12 SACHETS", "NO MIXING", "HALAL CERTIFIED", "POCKET-SIZE"].entries()) {
    await expect(badges.nth(i)).toHaveText(t);
    const b = (await badges.nth(i).locator(".fact-circle").boundingBox())!;
    expect(Math.abs(b.width - b.height)).toBeLessThan(2);
    expect(await badges.nth(i).locator(".fact-circle").evaluate((e) => getComputedStyle(e).borderTopLeftRadius)).toMatch(/^(999|46)/);
  }
  // accordions
  const inside = page.locator("#shop details", { hasText: "WHAT'S IN IT?" });
  const use = page.locator("#shop details", { hasText: "HOW DO I USE IT?" });
  await inside.locator("summary").click();
  await use.locator("summary").click();
  await expect(inside).toContainText("Beetroot honey");
  await expect(inside).toContainText("150 mg of caffeine and L-theanine");
  await expect(use).toContainText("Tear the notch.");
  expect(await page.locator("#shop").innerText()).not.toMatch(/TBC/);
  await expect(page.locator("#build-box")).toHaveCount(0);
  await ctx.close();
});

test("colour blocks: RED BURN, GOLD, CREATINE in their colours with a huge descriptor, angled carton and sachets, four confirmed callouts and a SHOP pill", async ({ browser }) => {
  const { ctx, page } = await open(browser, 390, 844);
  await page.goto("/");
  const blocks = page.locator("#blocks > section");
  await expect(blocks).toHaveCount(3);
  const expected = [
    { slug: "red-burn", bg: "rgb(184, 20, 62)", head: /Endurance honey/i, stat: /22\s*g/, shop: "SHOP RED BURN" },
    { slug: "gold", bg: "rgb(245, 180, 0)", head: /Energy honey/i, stat: /150\s*mg/, shop: "SHOP GOLD" },
    { slug: "creatine", bg: "rgb(77, 163, 255)", head: /Strength honey/i, stat: /5\s*g/, shop: "SHOP CREATINE" },
  ];
  for (const [i, e] of expected.entries()) {
    const b = blocks.nth(i);
    await expect(b).toHaveAttribute("id", `block-${e.slug}`);
    await expect(b).toHaveCSS("background-color", e.bg);
    await expect(b.locator("h2")).toHaveText(e.head);
    expect(await b.locator("h2").evaluate((el) => parseFloat(getComputedStyle(el).fontSize)), "a section title (26 to 30px on a phone)").toBeGreaterThanOrEqual(26);
    await expect(b.locator(".packshot")).toHaveCount(2); // the carton and the sachets
    const stats = b.locator("ul.grid > li");
    await expect(stats).toHaveCount(4);
    await expect(b).toContainText(e.stat);
    await expect(b).toContainText(/12\s*sachets per box/i);
    expect(await b.innerText()).not.toMatch(/TBC/);
    const shop = b.getByRole("link", { name: e.shop });
    await expect(shop).toHaveAttribute("href", `/products/${e.slug}`);
    expect(Number.parseFloat(await shop.evaluate((el) => getComputedStyle(el).borderTopLeftRadius))).toBeGreaterThanOrEqual(28);
    // each block is 560-860px tall on a 390px phone (one idea per section)
    const h = (await b.boundingBox())!.height;
    expect(h, `${e.slug} block height`).toBeGreaterThanOrEqual(560);
    expect(h, `${e.slug} block height`).toBeLessThanOrEqual(900);
  }
  // 2x2 grid
  const s0 = await blocks.nth(0).locator("ul.grid > li").evaluateAll((els) => els.map((e) => e.getBoundingClientRect().x));
  expect(new Set(s0.map((x) => Math.round(x))).size).toBe(2);
  await ctx.close();
});

test("colour blocks: no headline runs into the pouch at 768, 1024 and 1440 px", async ({ browser }) => {
  for (const [w, h] of [[768, 1024], [1024, 768], [1440, 900]]) {
    const { ctx, page } = await open(browser, w, h);
    await page.goto("/");
    for (const hd of await page.locator("#blocks h2").all()) {
      const fit = await hd.evaluate((e) => ({ sw: e.scrollWidth, cw: e.clientWidth }));
      expect(fit.sw, `headline wider than its column at ${w}px`).toBeLessThanOrEqual(fit.cw + 1);
      // and it does not touch the tilted pouch next to it
      const hb = (await hd.boundingBox())!;
      const pouch = (await hd.locator("xpath=ancestor::section[1]").locator(".packshot").first().boundingBox())!;
      const sameRow = hb.y < pouch.y + pouch.height && hb.y + hb.height > pouch.y;
      if (w >= 1024 && sameRow) expect(hb.x + hb.width <= pouch.x + 2 || pouch.x + pouch.width <= hb.x + 2, `headline overlaps the pouch at ${w}px`).toBe(true);
    }
    await ctx.close();
  }
});

test("honey band: cream background with approved copy", async ({ browser }) => {
  const { ctx, page } = await open(browser, 390, 844);
  await page.goto("/");
  const band = page.locator("#honey");
  await expect(band).toHaveCSS("background-color", "rgb(242, 239, 232)");
  await expect(band.locator("h2")).toContainText(/Honey\s*first/i);
  await expect(band).toContainText("Raw honey as the base.");
  await expect(band).toContainText("Made with 100% real honey.");
  await ctx.close();
});

test("comparison on a phone: one card per row, no sideways swipe, the MIEL+ answer large in acid, a 2x2 grid of alternatives", async ({ browser }) => {
  for (const w of [390, 360]) {
    const { ctx, page } = await open(browser, w, 844);
    await page.goto("/");
    const sec = page.locator("#compare");
    const cards = sec.locator("ul[data-compare-cards] > li");
    await expect(cards).toHaveCount(4);
    await expect(sec.locator("table")).toBeHidden(); // the table is for 640px and up
    expect(await sec.evaluate((e) => ({ sw: e.scrollWidth, cw: e.clientWidth }))).toEqual({ sw: w, cw: w });
    expect(await page.evaluate(() => document.documentElement.scrollWidth), `no horizontal scroll at ${w}px`).toBe(w);
    for (const r of ["Fits in a pocket", "No scoop or mixing", "Halal certified", "Stim-free option"]) await expect(sec.locator("h3", { hasText: r })).toBeVisible();
    const first = cards.nth(0);
    expect(await first.locator("h3").evaluate((e) => parseFloat(getComputedStyle(e).fontSize))).toBeGreaterThanOrEqual(16);
    expect(await first.locator("h3").evaluate((e) => parseFloat(getComputedStyle(e).fontSize))).toBeLessThanOrEqual(17);
    const big = first.locator("span.accent").first();
    await expect(big).toHaveText("Yes");
    expect(await big.evaluate((e) => parseFloat(getComputedStyle(e).fontSize))).toBeGreaterThanOrEqual(24);
    await expect(big).toHaveCSS("color", "rgb(218, 252, 105)");
    // the four alternatives in a 2x2 grid with their labels
    for (const [i, l] of ["GELS", "DRINKS", "PRE-WORKOUT", "COFFEE"].entries()) await expect(first.locator("dt").nth(i)).toHaveText(l);
    const pos = await first.locator("dl > div").evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y)]; }));
    expect(new Set(pos.map((p) => p[0])).size).toBe(2);
    expect(new Set(pos.map((p) => p[1])).size).toBe(2);
    for (const dt of await sec.locator("dt").all()) expect(await dt.evaluate((e) => parseFloat(getComputedStyle(e).fontSize))).toBeGreaterThanOrEqual(13);
    for (const dd of await sec.locator("dd").all()) expect(await dd.evaluate((e) => parseFloat(getComputedStyle(e).fontSize))).toBeGreaterThanOrEqual(15);
    // the four cards together stay compact
    const list = (await sec.locator("ul[data-compare-cards]").boundingBox())!;
    expect(list.height, `all four cards together at ${w}px`).toBeLessThanOrEqual(700);
    expect(await sec.innerText()).not.toMatch(/\b(better|best|worse|worst|cheap|dangerous|unhealthy)\b/i);
    await expect(sec).toContainText("A general comparison of product types. It names no brand.");
    await ctx.close();
  }
});

test("comparison from 640px up: the table with a sticky first column", async ({ browser }) => {
  for (const w of [768, 1440]) {
    const { ctx, page } = await open(browser, w, 900);
    await page.goto("/");
    const sec = page.locator("#compare");
    await expect(sec.locator("ul[data-compare-cards]")).toBeHidden();
    for (const c of ["MIEL+", "ENERGY GELS", "ENERGY DRINKS", "PRE-WORKOUT", "COFFEE"]) await expect(sec.locator("th", { hasText: c })).toBeVisible();
    expect(await sec.locator("tbody th").first().evaluate((e) => getComputedStyle(e).position)).toBe("sticky");
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
    await ctx.close();
  }
});

test("FAQ: six to eight confirmed answers, nothing TBC, ASK US on WhatsApp", async ({ browser }) => {
  const { ctx, page } = await open(browser, 390, 844);
  await page.goto("/");
  const n = await page.locator("#faq details").count();
  expect(n).toBeGreaterThanOrEqual(6);
  expect(n).toBeLessThanOrEqual(8);
  expect(await page.locator("#faq").innerText()).not.toMatch(/TBC/);
  await expect(page.locator("#faq").getByRole("link", { name: "ASK US" })).toHaveAttribute("href", /^https:\/\/wa\.me\/\d+/);
  await page.locator("#faq details").first().locator("summary").click();
  await expect(page.locator("#faq details").first()).toHaveAttribute("open", "");
  await ctx.close();
});

test("the page ends with the FAQ and the footer: four columns, the halal badge, payment note, socials, no newsletter field, no closing band", async ({ browser }) => {
  const { ctx, page } = await open(browser, 1440, 900);
  await page.goto("/");
  await expect(page.locator("#closing")).toHaveCount(0);
  const faqBottom = await page.locator("#faq").evaluate((e) => e.getBoundingClientRect().bottom + window.scrollY);
  const footTop = await page.locator("footer").evaluate((e) => e.getBoundingClientRect().top + window.scrollY);
  expect(Math.abs(footTop - faqBottom), "the footer follows the FAQ directly").toBeLessThanOrEqual(2);
  const foot = page.locator("footer");
  for (const col of ["Shop", "Help", "Company", "Contact"]) await expect(foot.locator("p").getByText(col, { exact: true })).toBeVisible();
  await expect(foot).toContainText("HALAL CERTIFIED");
  await expect(foot).toContainText("cash on delivery");
  await expect(foot.getByRole("link", { name: /Instagram/ })).toBeVisible();
  await expect(foot.locator("input")).toHaveCount(0);
  await expect(foot.getByRole("link", { name: "Join on WhatsApp" })).toHaveAttribute("href", /^https:\/\/wa\.me\//);
  await expect(foot).toContainText(/check with your doctor first/);
  for (const n of ["Shop by moment", "When to use"]) await expect(foot.getByRole("link", { name: n })).toHaveCount(0);
  await ctx.close();
});

test("phone: the mini add-to-cart bar appears after the lineup scrolls out of view, is under 56px, and adds to the cart; none on desktop", async ({ browser }) => {
  const { ctx, page } = await open(browser, 390, 844);
  await page.goto("/");
  const bar = page.locator("div.fixed:has(select[aria-label='Choose a flavour'])");
  await expect(bar).toHaveAttribute("aria-hidden", "true");
  await page.evaluate(() => window.scrollTo(0, document.getElementById("blocks")!.getBoundingClientRect().top + window.scrollY + 80));
  await expect(bar).toHaveAttribute("aria-hidden", "false");
  expect((await bar.boundingBox())!.height).toBeLessThan(56);
  await bar.getByRole("button", { name: "ADD TO CART" }).click();
  await expect(page.getByRole("button", { name: /Open cart, 1 items/ })).toBeAttached();
  await ctx.close();
  const d = await open(browser, 1440, 900);
  await d.page.goto("/");
  await expect(d.page.getByRole("combobox", { name: "Choose a flavour" })).toBeHidden();
  await d.ctx.close();
});

test("page length on a phone (was 9,007px before the three sections were removed)", async ({ browser }) => {
  const { ctx, page } = await open(browser, 390, 844);
  await page.goto("/");
  await scrollThrough(page);
  const h = await page.evaluate(() => document.documentElement.scrollHeight);
  const parts = await page.evaluate(() => [...document.querySelectorAll("main > [data-section] > *, footer")].map((e) => `${e.id || e.tagName.toLowerCase()}:${Math.round(e.getBoundingClientRect().height)}`).join(" "));
  expect(h, `page height ${h}: ${parts}`).toBeGreaterThanOrEqual(4500);
  expect(h, `page height ${h}: ${parts}`).toBeLessThanOrEqual(9000);
  await ctx.close();
});

test("COPY_CLAIMS=off renders a clean homepage with the same structure and no blank gaps", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, extraHTTPHeaders: { "x-forwarded-for": "198.18.3.250" } });
  const page = await ctx.newPage();
  await page.goto(COPY_OFF_URL + "/");
  expect(await sections(page)).toEqual(ORDER);
  await scrollThrough(page);
  const report = await layoutReport(page);
  expect(report, report.join("\n")).toEqual([]);
  const text = await page.evaluate(() => document.body.innerText);
  expect(text).toMatch(/SHOP RED BURN/);
  expect(text).toMatch(/Endurance honey/i);
  expect(text).toMatch(/Energy honey/i);
  expect(text).toMatch(/Strength honey/i);
  expect(text).not.toMatch(/alert and focused|quick carbs|builds up in your muscles|fast-digesting/i);
  await ctx.close();
});

test("no scarcity, offer, countdown or forbidden wording on the rendered home page", async ({ browser }) => {
  const { ctx, page } = await open(browser, 1440, 900);
  await page.goto("/");
  const text = (await page.evaluate(() => document.body.innerText)).split("RED BURN").join("RED ");
  expect(text).not.toMatch(/\b(pouches? left|only \d+ left|limited|hurry|last chance|selling fast|countdown|% off|discount|sale|offer)\b/i);
  expect(text).not.toMatch(/\b(burn\w*|fat loss|lose weight|muscle gain|cure[sd]?|treat\w*|prevent\w*|guarantee\w*|boost\w*|transform\w*)\b/i);
  await ctx.close();
});

for (const w of [390, 768, 1440]) {
  test(`full-page screenshot, no overflow, clipping, overlap or blank gaps at ${w}px`, async ({ browser }) => {
    const { ctx, page } = await open(browser, w, w === 1440 ? 900 : w === 768 ? 1024 : 844);
    await page.goto("/");
    await page.evaluate(() => document.fonts.ready);
    await scrollThrough(page);
    const report = await layoutReport(page);
    expect(report, report.join("\n")).toEqual([]);
    const broken = await page.evaluate(() => [...document.images].filter((i) => i.complete && i.currentSrc && i.naturalWidth === 0).map((i) => i.currentSrc));
    expect(broken).toEqual([]);
    await page.screenshot({ path: path.join(SHOTS, `home_${w}_full.png`), fullPage: true });
    await ctx.close();
  });
}

for (const [w, h] of [[390, 844], [1440, 900]]) {
  test(`every link and button on the homepage leads somewhere real (no missing section) at ${w}px`, async ({ browser }) => {
    const { ctx, page } = await open(browser, w, h);
    await page.goto("/");
    await page.getByRole("button", { name: "MENU" }).evaluate((e) => (e as HTMLElement).click());
    await expect(page.locator("#site-menu")).toBeVisible();
    const links = await page.evaluate(() => [...document.querySelectorAll("a[href]")].map((a) => ({ href: a.getAttribute("href")!, text: (a.textContent ?? "").trim().slice(0, 40) })));
    const seen = new Set<string>();
    for (const l of links) {
      if (/^(mailto:|tel:|https?:\/\/(?!localhost))/.test(l.href) || seen.has(l.href)) continue;
      seen.add(l.href);
      const hash = l.href.includes("#") ? l.href.split("#")[1] : "";
      if (hash) {
        expect(await page.locator(`[id="${hash}"]`).count(), `"${l.text}" -> ${l.href} points at a missing section`).toBeGreaterThan(0);
      } else {
        const res = await page.request.get(l.href.startsWith("http") ? l.href : l.href);
        expect(res.status(), `"${l.text}" -> ${l.href}`).toBeLessThan(400);
      }
    }
    expect(seen.size).toBeGreaterThan(8);
    // and clicking each same-page link really lands on its section
    for (const hash of ["faq"]) {
      await page.goto("/");
      await page.getByRole("button", { name: "MENU" }).evaluate((e) => (e as HTMLElement).click());
      await page.locator("#site-menu").getByRole("link", { name: "FAQ", exact: true }).evaluate((e) => (e as HTMLElement).click());
      await page.waitForTimeout(1500);
      const top = await page.evaluate((id) => Math.round(document.getElementById(id)!.getBoundingClientRect().top), hash);
      expect(top, `#${hash} lands under the header`).toBeGreaterThanOrEqual(-4);
      expect(top).toBeLessThanOrEqual(160);
    }
    await ctx.close();
  });
}
