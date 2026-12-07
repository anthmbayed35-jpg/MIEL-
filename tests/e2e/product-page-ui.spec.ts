import fs from "node:fs";
import path from "node:path";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { contrast } from "../../lib/colour";
import { ROOT } from "../support/e2e-env";

/**
 * The product page: (1) the value badges under the buy box and the other small chips and labels are SENTENCE case (the text is stored that way, no CSS
 * transform) in the body font, 15 to 16px, medium weight, and tidy on a 360px phone; (2) the flavour selector shows the selected flavour (its own colour,
 * AA contrast, a 2px acid outline, a check, aria-current), with a tinted hover, 48px targets, and is right on first load, after switching and after back and
 * forward, always landing at the top of the product. PAGE_UI_SHOTS_DIR=name saves screenshots to .scratch/page-ui/<name>.
 */
test.describe.configure({ mode: "default" });
test.setTimeout(120_000);

const FLAVOURS = [
  { slug: "red-burn", name: "RED BURN", bg: "rgb(184, 20, 62)" },
  { slug: "gold", name: "GOLD", bg: "rgb(245, 180, 0)" },
  { slug: "creatine", name: "CREATINE", bg: "rgb(77, 163, 255)" },
];
const ACID = "rgb(218, 252, 105)";
let ip = 30;
const open = async (browser: Browser, w: number, h: number) => {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 800, isMobile: w < 500 && browser.browserType().name() !== "firefox", deviceScaleFactor: w < 500 ? 2 : 1, extraHTTPHeaders: { "x-forwarded-for": `198.51.112.${ip++}` } });
  return { ctx, page: await ctx.newPage() };
};
const switcher = (page: Page) => page.getByRole("navigation", { name: "Choose flavour" });
const dir = () => (process.env.PAGE_UI_SHOTS_DIR ? path.join(ROOT, ".scratch", "page-ui", process.env.PAGE_UI_SHOTS_DIR) : null);

for (const [w, h] of [[360, 740], [390, 844], [1440, 900]] as [number, number][]) {
  test(`badges and small labels at ${w}px: sentence case, body font, 15-16px, medium, no overflow`, async ({ browser }) => {
    const { ctx, page } = await open(browser, w, h);
    await page.goto("/products/gold", { waitUntil: "load" });
    const badges = page.locator("ul:has(> li:text-is('Real honey')) > li");
    await expect(badges).toHaveText(["Real honey", "Halal certified", "Cash on delivery"]);
    const styles = await badges.evaluateAll((els) =>
      (els as HTMLElement[]).map((e) => {
        const c = getComputedStyle(e);
        const r = e.getBoundingClientRect();
        return { t: e.innerText, tt: c.textTransform, ff: c.fontFamily, fs: parseFloat(c.fontSize), fw: c.fontWeight, ls: c.letterSpacing, h: r.height, right: r.right, left: r.left };
      }),
    );
    for (const s of styles) {
      expect(s.tt, `${s.t}: no text-transform`).toBe("none");
      expect(s.ff, `${s.t}: body font`).not.toMatch(/mono/i);
      expect(s.fs, `${s.t}: 15 to 16px`).toBeGreaterThanOrEqual(15);
      expect(s.fs, `${s.t}: 15 to 16px`).toBeLessThanOrEqual(16);
      expect(Number(s.fw), `${s.t}: medium weight`).toBeGreaterThanOrEqual(500);
      expect(s.h, `${s.t}: tap-sized`).toBeGreaterThanOrEqual(48);
      expect(s.left, `${s.t} inside the screen`).toBeGreaterThanOrEqual(0);
      expect(s.right, `${s.t} inside the screen`).toBeLessThanOrEqual(w);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), "sideways scroll").toBeLessThanOrEqual(0);

    // the other small labels of the product page: in the text, sentence case; none of them transformed by CSS
    const info = await page.evaluate(() => {
      const upper = (sel: string) => [...document.querySelectorAll(sel)].map((e) => ({ t: (e as HTMLElement).innerText.trim(), tt: getComputedStyle(e).textTransform }));
      return {
        chips: upper("ul:has(> li.glass-flat):has(> li:first-child:where(:not(:empty))) > li.glass-flat").filter((x) => /sachets|each|caffeine|creatine|stim/i.test(x.t)),
        dt: upper("dl dt"),
        dd: upper("dl dd"),
        label: upper("nav[aria-label='Choose flavour'] > p"),
        qty: [...document.querySelectorAll("p")].filter((p) => /^\d+ boxe?s?$/i.test(p.textContent?.trim() ?? "")).map((p) => ({ t: p.textContent!.trim(), tt: getComputedStyle(p).textTransform })),
        sachet: [...document.querySelectorAll("span")].filter((s) => /\/ sachet/i.test(s.textContent ?? "") && s.children.length <= 1).map((s) => ({ t: s.textContent!.trim(), tt: getComputedStyle(s).textTransform })),
      };
    });
    expect(info.chips.map((c) => c.t)).toEqual(["12 sachets", "~21 g each", "150 mg caffeine"]);
    expect(info.label.map((c) => c.t)).toEqual(["Flavour"]);
    expect(info.qty.map((c) => c.t)).toEqual(["1 box"]);
    expect(info.sachet.some((s) => /\$2\.50 \/ sachet/.test(s.t))).toBe(true);
    for (const x of [...info.chips, ...info.dt, ...info.dd, ...info.label, ...info.qty, ...info.sachet]) expect(x.tt, `${x.t}: no CSS caps`).toBe("none");
    expect(info.dd.map((d) => d.t)).toEqual(expect.arrayContaining(["Vanilla", "~21 g", "12", "150 mg"]));
    // the product name, section headings and the tagline stay in capitals
    expect(await page.locator("h1").evaluate((e) => getComputedStyle(e).textTransform)).toBe("uppercase");
    expect(await page.getByTestId("tagline").evaluate((e) => getComputedStyle(e).textTransform)).toBe("uppercase");
    expect(await page.locator("h2").first().evaluate((e) => getComputedStyle(e).textTransform)).toBe("uppercase");
    if (dir() && w !== 360) {
      fs.mkdirSync(dir()!, { recursive: true });
      await badges.first().scrollIntoViewIfNeeded();
      await page.evaluate(() => window.scrollBy(0, -420));
      await page.waitForTimeout(400);
      await page.screenshot({ path: path.join(dir()!, `badges-gold-${w}.png`) });
    }
    await ctx.close();
  });
}

test("a long badge wraps to two lines on a 360px phone instead of overflowing", async ({ browser }) => {
  const { ctx, page } = await open(browser, 360, 740);
  await page.goto("/products/red-burn", { waitUntil: "load" });
  const badge = page.locator("li:text-is('Cash on delivery')");
  const box = (await badge.boundingBox())!;
  expect(box.x + box.width).toBeLessThanOrEqual(360);
  const lines = await badge.evaluate((e) => {
    const r = document.createRange();
    r.selectNodeContents(e);
    return new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size; // the lines of the text itself
  });
  expect(lines).toBeLessThanOrEqual(2);
  expect(await badge.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(1);
  await ctx.close();
});

for (const [w, h] of [[390, 844], [1440, 900]] as [number, number][]) {
  for (const f of FLAVOURS) {
    test(`flavour selector at ${w}px on /products/${f.slug}: ${f.name} is selected (its colour, AA text, 2px acid outline, check, aria-current), the others are not`, async ({ browser }) => {
      const { ctx, page } = await open(browser, w, h);
      await page.goto(`/products/${f.slug}`, { waitUntil: "load" });
      const nav = switcher(page);
      const links = nav.getByRole("link");
      await expect(links).toHaveCount(3);
      for (const o of FLAVOURS) {
        const link = nav.getByRole("link", { name: o.name });
        const on = o.slug === f.slug;
        await expect(link).toHaveAttribute("data-selected", on ? "true" : "false");
        if (on) await expect(link).toHaveAttribute("aria-current", "page");
        else await expect(link).not.toHaveAttribute("aria-current", /.*/);
        const s = await link.evaluate((e) => {
          const c = getComputedStyle(e);
          const r = e.getBoundingClientRect();
          return { bg: c.backgroundColor, color: c.color, ow: c.outlineWidth, os: c.outlineStyle, oc: c.outlineColor, svg: e.querySelectorAll("svg").length, cls: e.className, w: r.width, h: r.height, text: (e as HTMLElement).innerText.trim(), over: e.scrollWidth - e.clientWidth };
        });
        expect(s.w, `${o.name} tap width`).toBeGreaterThanOrEqual(48);
        expect(s.h, `${o.name} tap height`).toBeGreaterThanOrEqual(48);
        expect(s.over, `${o.name} text fits its button`).toBeLessThanOrEqual(1);
        if (on) {
          expect(s.bg, "filled in the flavour colour").toBe(o.bg);
          expect(s.cls).toContain("flav-on");
          expect(s.os).toBe("solid");
          expect(s.ow).toBe("2px");
          expect(s.oc).toBe(ACID);
          expect(s.svg, "a check icon before the name").toBe(1);
          expect(contrast(s.color, s.bg), `${o.name}: text ${s.color} on ${s.bg} is at least AA (4.5:1)`).toBeGreaterThanOrEqual(4.5);
        } else {
          expect(s.bg, `${o.name} is not filled`).not.toBe(o.bg);
          expect(s.svg).toBe(0);
          expect(s.cls).not.toContain("flav-on");
        }
      }
      // an unselected flavour is tinted in ITS colour on hover and has a visible focus ring
      const other = FLAVOURS.find((x) => x.slug !== f.slug)!;
      const ol = nav.getByRole("link", { name: other.name });
      const before = await ol.evaluate((e) => getComputedStyle(e).backgroundColor);
      if (w >= 800) {
        await ol.hover();
        await page.waitForTimeout(300);
        const hov = await ol.evaluate((e) => ({ bg: getComputedStyle(e).backgroundColor, border: getComputedStyle(e).borderColor }));
        expect(hov.bg).not.toBe(before);
        expect(hov.border).toBe(other.bg);
      }
      await ol.focus();
      await page.keyboard.press("Shift+Tab");
      await page.keyboard.press("Tab");
      const focus = await ol.evaluate((e) => ({ ow: getComputedStyle(e).outlineWidth, os: getComputedStyle(e).outlineStyle, matches: e.matches(":focus-visible") }));
      expect(focus.matches).toBe(true);
      expect(focus.os).toBe("solid");
      expect(parseFloat(focus.ow)).toBeGreaterThanOrEqual(2);
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
      if (dir()) {
        fs.mkdirSync(dir()!, { recursive: true });
        await nav.scrollIntoViewIfNeeded();
        await page.evaluate((big) => window.scrollBy(0, big ? -260 : 140), w >= 800);
        await page.mouse.move(0, 0);
        await page.waitForTimeout(400);
        await page.screenshot({ path: path.join(dir()!, `buybox-${f.slug}-${w}.png`) });
      }
      await ctx.close();
    });
  }

  test(`flavour selector at ${w}px: right after switching, after back and forward, and every switch lands at the top of the product`, async ({ browser }) => {
    const { ctx, page } = await open(browser, w, h);
    const selected = async () => switcher(page).locator("a[data-selected='true']").evaluateAll((els) => els.map((e) => ({ slug: e.getAttribute("data-flavour"), bg: getComputedStyle(e).backgroundColor })));
    await page.goto("/products/red-burn", { waitUntil: "load" });
    expect(await selected()).toEqual([{ slug: "red-burn", bg: FLAVOURS[0].bg }]);
    for (const f of [FLAVOURS[1], FLAVOURS[2], FLAVOURS[0]]) {
      await switcher(page).scrollIntoViewIfNeeded();
      await page.evaluate(() => window.scrollBy(0, 200));
      await switcher(page).getByRole("link", { name: f.name }).click();
      await page.waitForURL(new RegExp(`/products/${f.slug}$`));
      await page.waitForTimeout(700);
      expect(await selected(), `after switching to ${f.name}`).toEqual([{ slug: f.slug, bg: f.bg }]);
      // the visitor is at the top of the product, not scrolled down to the bottom
      expect(await page.evaluate(() => window.scrollY), `${f.name}: scroll position after switching`).toBeLessThanOrEqual(60);
      await expect(page.getByRole("heading", { level: 1 })).toContainText(f.name);
    }
    // history: back and forward restore the right highlight
    await page.goBack();
    await page.waitForURL(/\/products\/creatine$/);
    expect(await selected(), "back").toEqual([{ slug: "creatine", bg: FLAVOURS[2].bg }]);
    await page.goBack();
    await page.waitForURL(/\/products\/gold$/);
    expect(await selected(), "back again").toEqual([{ slug: "gold", bg: FLAVOURS[1].bg }]);
    await page.goForward();
    await page.waitForURL(/\/products\/creatine$/);
    expect(await selected(), "forward").toEqual([{ slug: "creatine", bg: FLAVOURS[2].bg }]);
    await page.reload({ waitUntil: "load" });
    expect(await selected(), "reload").toEqual([{ slug: "creatine", bg: FLAVOURS[2].bg }]);
    await ctx.close();
  });
}
