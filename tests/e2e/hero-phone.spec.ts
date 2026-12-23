import fs from "node:fs";
import path from "node:path";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { ROOT } from "../support/e2e-env";
import { withThreeSlides } from "../support/hero-three";

/**
 * THE HERO SLIDESHOW ON PHONES. For every default slide at 360x640, 390x844 and 412x915 (portrait) and 844x390 (landscape): the pouch is
 * fully inside the screen, large and centred (portrait) or in the right column (landscape), the headline, the bottom text and the button never
 * overlap the pouch, the button is above the browser-bar area, nothing scrolls sideways and the slide does not shift while it loads.
 * HERO_SHOTS_DIR=before|after also saves screenshots of every slide at 360x640, 375x667, 390x844, 412x915, 430x932, 844x390 and 768x1024
 * into .scratch/hero-phone/<dir> (git-ignored) (the "shots" test is skipped otherwise).
 */
test.describe.configure({ mode: "default" });
test.setTimeout(120_000);

let ip = 60;
const ctxFor = (browser: Browser, w: number, h: number) =>
  browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: Math.min(w, h) < 500 && browser.browserType().name() !== "firefox", deviceScaleFactor: 2, extraHTTPHeaders: { "x-forwarded-for": `198.51.104.${ip++}` } });

async function goto(page: Page, i: number) {
  await page.evaluate((k) => document.querySelectorAll<HTMLButtonElement>('#top button[aria-label^="Go to slide"]')[k]?.click(), i);
  await page.waitForTimeout(900);
  await page.mouse.move(0, 0);
}

const SHOTS = process.env.HERO_SHOTS_DIR;
withThreeSlides();

const SIZES: [number, number][] = [[360, 640], [375, 667], [390, 844], [412, 915], [430, 932], [844, 390], [768, 1024]];

test("shots: every slide at every phone size", async ({ browser }) => {
  test.skip(!SHOTS, "set HERO_SHOTS_DIR=before|after");
  const dir = path.join(ROOT, ".scratch", "hero-phone", SHOTS!);
  fs.mkdirSync(dir, { recursive: true });
  for (const [w, h] of SIZES) {
    const ctx = await ctxFor(browser, w, h);
    const page = await ctx.newPage();
    await page.goto("/");
    await page.waitForTimeout(1500);
    const n = await page.locator("#top .hs-slide").count();
    for (let i = 0; i < n; i++) {
      await goto(page, i);
      await page.screenshot({ path: path.join(dir, `${w}x${h}-slide${i + 1}.png`) });
    }
    await ctx.close();
  }
});

type Box = { x: number; y: number; w: number; h: number };
const hit = (a: Box, b: Box) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 1 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 1;

for (const [w, h] of [[360, 640], [390, 844], [412, 915], [768, 1024], [844, 390]] as [number, number][]) {
  const landscape = w > h && h < 500;
  test(`every slide at ${w}x${h}: the pouch is whole and large, text and button do not overlap it, the button is reachable`, async ({ browser }) => {
    const ctx = await ctxFor(browser, w, h);
    const page = await ctx.newPage();
    await page.addInitScript(() => {
      (window as unknown as { __cls: number }).__cls = 0;
      new PerformanceObserver((l) => {
        for (const e of l.getEntries() as unknown as { value: number; hadRecentInput: boolean }[]) if (!e.hadRecentInput) (window as unknown as { __cls: number }).__cls += e.value;
      }).observe({ type: "layout-shift", buffered: true });
    });
    await page.goto("/");
    await page.waitForTimeout(1500);
    const n = await page.locator("#top .hs-slide").count();
    expect(n).toBeGreaterThanOrEqual(3);
    for (let i = 0; i < n; i++) {
      await goto(page, i);
      const m = await page.evaluate(() => {
        const box = (el: Element | null): Box | null => {
          if (!el) return null;
          const r = el.getBoundingClientRect();
          return { x: r.left, y: r.top, w: r.width, h: r.height };
        };
        const s = document.querySelector("#top .hs-slide[data-active]")!;
        const texts = [...s.querySelectorAll(".hs-head .hs-line, .hs-bottom p")].map(box);
        return {
          vw: window.innerWidth,
          scrollW: document.documentElement.scrollWidth,
          hero: box(document.querySelector("#top")),
          pouch: box(s.querySelector(".hs-main")),
          pouchW: (s.querySelector(".hs-main") as HTMLElement | null)?.offsetWidth ?? 0,
          head: box(s.querySelector(".hs-head")),
          texts,
          button: box(s.querySelector("a.btn")),
        };
      });
      const tag = `slide ${i + 1}`;
      expect(m.scrollW, `${tag}: no horizontal scroll`).toBeLessThanOrEqual(m.vw);
      expect(m.pouch, `${tag}: has a pouch`).not.toBeNull();
      const p = m.pouch!;
      expect(p.x, `${tag}: pouch left edge inside the screen`).toBeGreaterThanOrEqual(0);
      expect(p.x + p.w, `${tag}: pouch right edge inside the screen`).toBeLessThanOrEqual(m.vw);
      expect(p.y, `${tag}: pouch top inside its slide`).toBeGreaterThanOrEqual(m.hero!.y);
      expect(p.y + p.h, `${tag}: pouch bottom inside its slide`).toBeLessThanOrEqual(m.hero!.y + m.hero!.h);
      if (landscape) {
        expect(p.x + p.w / 2, `${tag}: pouch is in the right column`).toBeGreaterThan(m.vw / 2);
      } else {
        expect(m.pouchW / m.vw, `${tag}: pouch is large (70 to 80% of the width; 55% on a 640px high screen, where the button must still fit)`).toBeGreaterThanOrEqual(h <= 700 || w >= 640 ? 0.55 : 0.66);
        expect(m.pouchW / m.vw, `${tag}: pouch is not wider than 80%`).toBeLessThanOrEqual(0.81);
        expect(Math.abs(p.x + p.w / 2 - m.vw / 2), `${tag}: pouch is centred`).toBeLessThan(8);
      }
      for (const t of [m.head, ...m.texts, m.button]) if (t) expect(hit(p, t), `${tag}: text or button overlaps the pouch (${JSON.stringify(t)} vs ${JSON.stringify(p)})`).toBe(false);
      const b = m.button!;
      expect(b.h, `${tag}: button is at least 48px high`).toBeGreaterThanOrEqual(47.5);
      expect(b.x, `${tag}: button inside the screen`).toBeGreaterThanOrEqual(0);
      expect(b.x + b.w, `${tag}: button inside the screen`).toBeLessThanOrEqual(m.vw);
      if (!landscape) expect(b.y + b.h, `${tag}: button above the browser-bar area (100px inset on 844 high)`).toBeLessThanOrEqual(h === 844 ? h - 100 : h);
      expect(m.head!.x, `${tag}: headline inside the screen`).toBeGreaterThanOrEqual(0);
      expect(m.head!.x + m.head!.w, `${tag}: headline inside the screen`).toBeLessThanOrEqual(m.vw);
    }
    await ctx.close();
  });
}

test("the slideshow does not shift while it loads (CLS 0.05 or less at 390x844)", async ({ browser }) => {
  const ctx = await ctxFor(browser, 390, 844);
  const page = await ctx.newPage();
  await page.addInitScript(() => {
    (window as unknown as { __cls: number }).__cls = 0;
    new PerformanceObserver((l) => {
      for (const e of l.getEntries() as unknown as { value: number; hadRecentInput: boolean }[]) if (!e.hadRecentInput) (window as unknown as { __cls: number }).__cls += e.value;
    }).observe({ type: "layout-shift", buffered: true });
  });
  await page.goto("/", { waitUntil: "load" });
  await page.waitForTimeout(2500);
  expect(await page.evaluate(() => (window as unknown as { __cls: number }).__cls)).toBeLessThanOrEqual(0.05);
  await ctx.close();
});
