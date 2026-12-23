import { expect, test, type Browser, type Page } from "@playwright/test";

/**
 * The compact phone scale (screens up to 480px) and the four fact badges. Real sizes only: no CSS zoom, no transform, no fixed viewport width,
 * pinch zoom never blocked. Desktop keeps its sizes.
 */
const PAGES = ["/", "/collections/the-lineup", "/products/red-burn", "/products/gold", "/products/creatine", "/checkout", "/ambassadors", "/credits", "/contact", "/track", "/does-not-exist"];

async function open(browser: Browser, width: number, height: number) {
  const ctx = await browser.newContext({ viewport: { width, height }, isMobile: width <= 480, hasTouch: width <= 480, reducedMotion: "reduce" });
  return { ctx, page: await ctx.newPage() };
}
const px = (page: Page, selector: string, prop: "fontSize" | "height" = "fontSize") =>
  page.locator(selector).first().evaluate((e, p) => parseFloat(getComputedStyle(e)[p as "fontSize"]), prop);

test("360px: no badge label overflows its column, breaks a word or sits inside the circle", async ({ browser }) => {
  const { ctx, page } = await open(browser, 360, 740);
  await page.goto("/");
  const list = page.getByRole("list", { name: "Facts", exact: true });
  await list.scrollIntoViewIfNeeded();
  const items = await list.locator("li").evaluateAll((lis) =>
    lis.map((li) => {
      const col = li.getBoundingClientRect();
      const circle = li.querySelector(".fact-circle")!.getBoundingClientRect();
      const label = li.querySelector<HTMLElement>(".fact-label")!;
      const l = label.getBoundingClientRect();
      const words = [...label.querySelectorAll<HTMLElement>(".whitespace-nowrap")].map((w) => ({ t: w.textContent, lines: w.getClientRects().length, left: w.getBoundingClientRect().left, right: w.getBoundingClientRect().right }));
      return { text: label.textContent, col: [col.left, col.right], top: col.top, circle: [circle.width, circle.height, circle.bottom], labelTop: l.top, lines: l.height / parseFloat(getComputedStyle(label).lineHeight), overflow: label.scrollWidth - label.clientWidth, words, size: parseFloat(getComputedStyle(label).fontSize) };
    }),
  );
  expect(items.map((i) => i.text)).toEqual(["12 SACHETS", "NO MIXING", "HALAL CERTIFIED", "POCKET-SIZE"]);
  expect(new Set(items.map((i) => Math.round(i.top))).size, "one row").toBe(1);
  for (const i of items) {
    expect(Math.round(i.circle[0]), `${i.text}: 64px circle`).toBe(64);
    expect(Math.round(i.circle[1])).toBe(64);
    expect(i.labelTop, `${i.text}: label under the circle`).toBeGreaterThan(i.circle[2]);
    expect(i.overflow, `${i.text}: label overflows`).toBeLessThanOrEqual(0);
    expect(i.lines, `${i.text}: at most two lines`).toBeLessThanOrEqual(2.1);
    expect(i.size).toBeGreaterThanOrEqual(12);
    expect(i.size).toBeLessThanOrEqual(13);
    for (const w of i.words) {
      expect(w.lines, `${w.t} broken across lines`).toBe(1);
      expect(w.left, `${w.t} leaves its column`).toBeGreaterThanOrEqual(i.col[0] - 0.5);
      expect(w.right, `${w.t} leaves its column`).toBeLessThanOrEqual(i.col[1] + 0.5);
    }
  }
  await ctx.close();
});

test("desktop badges are 88px circles", async ({ browser }) => {
  const { ctx, page } = await open(browser, 1440, 900);
  await page.goto("/");
  expect(Math.round(await px(page, ".fact-circle", "height"))).toBe(88);
  await ctx.close();
});

for (const width of [360, 390, 412]) {
  test(`${width}px: no page scrolls sideways and no headline word is cut or broken`, async ({ browser }) => {
    const { ctx, page } = await open(browser, width, 800);
    for (const path of PAGES) {
      await page.goto(path);
      const m = await page.evaluate(() => {
        const vw = document.documentElement.clientWidth;
        const bad: string[] = [];
        for (const h of document.querySelectorAll<HTMLElement>("h1.display, h2.display, h3.display")) {
          if (h.closest("[inert]") || !h.getClientRects().length) continue;
          // every word on one line and inside the screen
          const walk = document.createTreeWalker(h, NodeFilter.SHOW_TEXT);
          for (let n = walk.nextNode(); n; n = walk.nextNode())
            for (const word of n.textContent!.matchAll(/\S+/g)) {
              const range = document.createRange();
              range.setStart(n, word.index);
              range.setEnd(n, word.index + word[0].length);
              const rects = [...range.getClientRects()];
              const tops = new Set(rects.map((r) => Math.round(r.top)));
              const inCarousel = !!h.closest("[aria-roledescription=carousel]");
              if (tops.size > 1 && !word[0].includes("-")) bad.push(`${word[0]} is broken`);
              if (!inCarousel && rects.some((r) => r.left < 8 || r.right > vw - 8)) bad.push(`${word[0]} touches the edge`);
            }
        }
        const small = [...document.querySelectorAll<HTMLElement>("input:not([type=hidden]):not([type=checkbox]):not([type=radio]),select,textarea")].filter((e) => parseFloat(getComputedStyle(e).fontSize) < 16).map((e) => e.outerHTML.slice(0, 80));
        return { over: document.documentElement.scrollWidth - vw, bad, small, meta: document.querySelector("meta[name=viewport]")?.getAttribute("content") };
      });
      expect(m.over, `${path} scrolls sideways`).toBeLessThanOrEqual(0);
      expect(m.bad, path).toEqual([]);
      expect(m.small, `${path}: fields under 16px`).toEqual([]);
      expect(m.meta, path).toBe("width=device-width, initial-scale=1");
    }
    await ctx.close();
  });
}

test("390px: the compact sizes", async ({ browser }) => {
  const { ctx, page } = await open(browser, 390, 844);
  await page.goto("/");
  expect(await px(page, "body")).toBe(16);
  expect(Math.round((await page.locator("[data-announcement-strip]").boundingBox())!.height)).toBe(34);
  expect(Math.round((await page.locator(".site-header > header").boundingBox())!.height)).toBe(52);
  const title = await px(page, "#shop h2.h-section");
  expect(title).toBeGreaterThanOrEqual(26);
  expect(title).toBeLessThanOrEqual(30);
  const name = await px(page, "#shop h3.h-product");
  expect(name).toBeGreaterThanOrEqual(22);
  expect(name).toBeLessThanOrEqual(24);
  expect(await px(page, "#shop .price")).toBe(22);
  const card = (await page.locator("#shop li.reveal").first().boundingBox())!;
  expect(card.width / 390, "a card is about 78% of the screen, so the next one peeks").toBeCloseTo(0.78, 1);
  const add = (await page.locator("#shop .product-card button.btn").first().boundingBox())!;
  expect(Math.round(add.height)).toBe(48);
  await ctx.close();
});

for (const size of [{ w: 360, h: 640 }, { w: 390, h: 844 }, { w: 412, h: 915 }]) {
  test(`product photo at ${size.w}x${size.h} is no taller than 55% of the screen`, async ({ browser }) => {
    const { ctx, page } = await open(browser, size.w, size.h);
    await page.goto("/products/red-burn");
    const slide = (await page.locator('[data-pswap="gallery"] ul li').first().boundingBox())!;
    expect(slide.height / size.h).toBeLessThanOrEqual(0.55);
    const h1 = await px(page, "main h1");
    expect(h1).toBeGreaterThanOrEqual(32);
    expect(h1).toBeLessThanOrEqual(38);
    await ctx.close();
  });
}

test("desktop sizes are unchanged: 18px body, 40px strip, 56px header", async ({ browser }) => {
  const { ctx, page } = await open(browser, 1440, 900);
  await page.goto("/");
  expect(await px(page, "body")).toBe(18);
  expect(Math.round((await page.locator("[data-announcement-strip]").boundingBox())!.height)).toBe(40);
  expect(Math.round((await page.locator(".site-header > header").boundingBox())!.height)).toBe(56);
  await ctx.close();
});

test("the header is solid enough that nothing behind it can be read", async ({ browser }) => {
  const { ctx, page } = await open(browser, 390, 844);
  await page.goto("/");
  await page.mouse.wheel(0, 1600);
  const bg = await page.locator(".site-header > header").evaluate((e) => getComputedStyle(e).backgroundColor);
  const alpha = Number(/(?:\/|,)\s*([\d.]+)\)$/.exec(bg)?.[1] ?? 1);
  expect(alpha, bg).toBeGreaterThanOrEqual(0.95);
  await ctx.close();
});
