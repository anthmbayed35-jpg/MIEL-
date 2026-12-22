import fs from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { ROOT } from "../support/e2e-env";
import { withThreeSlides } from "../support/hero-three";

/**
 * All three hero slides show the product at the SAME size. For every screen size the rendered carton is measured on each slide (the height it is actually
 * painted at: the product box, which holds every cut-out with object-fit contain, bottom aligned, times the scale of the group) and the heights may differ by
 * 3% at most. Nothing is cropped (the carton stays inside the slide and the screen) and the carton never overlaps the headline, the text or the button.
 * Results go to test-results/hero-sizes.json. HERO_SIZE_SHOTS_DIR=name saves screenshots to .scratch/hero-size/<name>.
 */
test.describe.configure({ mode: "default" });
test.setTimeout(120_000);

withThreeSlides();

const SIZES: [number, number][] = [[360, 640], [390, 844], [412, 915], [768, 1024], [1440, 900]];
const NAMES = ["RED BURN", "GOLD", "CREATINE"];

async function measure(page: Page) {
  return page.evaluate(() => {
    const slide = document.querySelector("#top .hs-slide[data-active]") as HTMLElement;
    const root = slide.querySelector(".hs-root") as HTMLElement;
    const main = slide.querySelector(".hs-main") as HTMLElement;
    const pouch = slide.querySelector(".hs-pouch") as HTMLElement;
    const img = main.querySelector("img.hs-pic") as HTMLImageElement;
    const ow = main.offsetWidth;
    const oh = main.offsetHeight;
    const ratio = img.naturalWidth / img.naturalHeight;
    const k = pouch.getBoundingClientRect().height / pouch.offsetHeight; // the scale of the group (1 by default)
    const rect = (e: Element) => {
      const r = e.getBoundingClientRect();
      return { x: r.left, y: r.top, w: r.width, h: r.height, r: r.right, b: r.bottom };
    };
    return {
      loaded: img.complete && img.naturalWidth > 0,
      boxW: ow * k,
      boxH: oh * k,
      paintH: Math.min(oh, ow / ratio) * k,
      paintW: Math.min(ow, oh * ratio) * k,
      main: rect(main),
      root: rect(root),
      vw: window.innerWidth,
      head: [...slide.querySelectorAll(".hs-line")].map(rect),
      text: [...slide.querySelectorAll(".hs-bottom p, .hs-bottom a")].map(rect),
    };
  });
}
const hit = (a: { x: number; y: number; r: number; b: number }, b: { x: number; y: number; r: number; b: number }) => a.x < b.r && a.r > b.x && a.y < b.b && a.b > b.y;

test("the carton is the same size on all three slides at 360, 390, 412, 768 and 1440 wide: heights within 3%, nothing cropped, nothing over the text", async ({ browser }) => {
  const report: Record<string, unknown> = {};
  const dir = process.env.HERO_SIZE_SHOTS_DIR ? path.join(ROOT, ".scratch", "hero-size", process.env.HERO_SIZE_SHOTS_DIR) : null;
  if (dir) fs.mkdirSync(dir, { recursive: true });
  for (const [w, h] of SIZES) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 800, isMobile: w < 500 && browser.browserType().name() !== "firefox", deviceScaleFactor: w < 500 ? 2 : 1, extraHTTPHeaders: { "x-forwarded-for": `198.51.111.${w % 250}` } });
    const page = await ctx.newPage();
    await page.goto("/", { waitUntil: "load" });
    await page.waitForTimeout(900);
    await page.getByRole("button", { name: /Pause slideshow/ }).evaluate((e: HTMLElement) => e.click());
    const m: Awaited<ReturnType<typeof measure>>[] = [];
    for (const [k] of NAMES.entries()) {
      await page.getByRole("button", { name: new RegExp(`Go to slide ${k + 1}`) }).evaluate((e: HTMLElement) => e.click());
      await page.waitForTimeout(700);
      await expect.poll(async () => (await measure(page)).loaded, { timeout: 15_000 }).toBe(true);
      m.push(await measure(page));
      if (dir) await page.screenshot({ path: path.join(dir, `slide-${k + 1}-${w}.png`) });
    }
    const hs = m.map((x) => x.paintH);
    const spread = (Math.max(...hs) - Math.min(...hs)) / Math.max(...hs);
    report[`${w}x${h}`] = { paintH: hs.map((x) => Math.round(x * 10) / 10), paintW: m.map((x) => Math.round(x.paintW)), boxH: m.map((x) => Math.round(x.boxH)), spreadPct: Math.round(spread * 1000) / 10 };
    expect(spread, `${w}px: carton heights ${hs.map(Math.round).join(" / ")} differ by ${(spread * 100).toFixed(1)}%`).toBeLessThanOrEqual(0.03);
    const bh = m.map((x) => x.boxH);
    expect((Math.max(...bh) - Math.min(...bh)) / Math.max(...bh), `${w}px: the product boxes have the same height`).toBeLessThanOrEqual(0.01);
    for (const [i, x] of m.entries()) {
      const tag = `${w}px ${NAMES[i]}`;
      // not cropped: the whole group is inside the slide and the screen
      expect(x.main.x, `${tag}: left edge`).toBeGreaterThanOrEqual(x.root.x - 2);
      expect(x.main.r, `${tag}: right edge`).toBeLessThanOrEqual(Math.min(x.root.r, x.vw) + 2);
      expect(x.main.y, `${tag}: top edge`).toBeGreaterThanOrEqual(x.root.y - 2);
      expect(x.main.b, `${tag}: bottom edge`).toBeLessThanOrEqual(x.root.b + 2);
      // nothing over the headline, the line of text or the button
      for (const t of [...x.head, ...x.text]) expect(hit(x.main, t), `${tag}: the carton overlaps text (${JSON.stringify(t)})`).toBe(false);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `${w}px sideways scroll`).toBeLessThanOrEqual(0);
    await ctx.close();
  }
  fs.mkdirSync(path.join(ROOT, "test-results"), { recursive: true });
  fs.writeFileSync(path.join(ROOT, "test-results", "hero-sizes.json"), JSON.stringify(report, null, 2));
});
