import fs from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { galleryPhotos, products } from "../../config/products";
import { photoMeta } from "../../config/photos.generated";
import { ROOT } from "../support/e2e-env";
import { withThreeSlides } from "../support/hero-three";

/**
 * The photos of all three flavours on the home page and on the GOLD / CREATINE product pages: hero lineup with a flavour
 * switcher, one ingredients band per flavour, the four-slot gallery, swipe on a phone, tap targets, explicit width/height,
 * lazy vs prioritised loading, glow colours, and that no pouch picture is ever requested any more.
 * Also records what an image costs on a phone (test-results/image-weight.json).
 */
test.describe.configure({ mode: "default" });

const FLAVOURS = ["red-burn", "gold", "creatine"] as const;
const NAME: Record<string, string> = { "red-burn": "RED BURN", gold: "GOLD", creatine: "CREATINE" };
/** The intrinsic size the pipeline recorded for a served file (".../gold-carton-front-1080.webp" -> config/photos.generated.ts). */
const metaOf = (src: string) => photoMeta[src.replace(/-\d+\.(avif|webp)$/, "")];
const loaded = (page: Page, sel: string) => page.locator(sel).first().evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0);

function spyRequests(page: Page) {
  const urls: string[] = [];
  page.on("request", (r) => urls.push(r.url()));
  return urls;
}
/** Preloaded PRODUCT photos (the brand logos are preloaded by the layout as before). */
const productPreloads = (page: Page) =>
  page.locator("link[rel=preload][as=image]").evaluateAll((els) => els.map((l) => (l.getAttribute("href") ?? "") + (l.getAttribute("imagesrcset") ?? "")).filter((v) => v.includes("/images/products/")));

async function scrollThrough(page: Page) {
  await page.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += 500) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 60));
    }
  });
  await page.waitForTimeout(500);
}

test.describe("home page", () => {
  withThreeSlides();
  test("the hero shows every flavour's angled carton and sachets, and the all-products lineup shows each carton front", async ({ page }) => {
    await page.goto("/");
    for (const slug of FLAVOURS) {
      await expect(page.locator(`#top img[src*='${slug}-carton-angle']`), slug).toHaveCount(1);
      await expect(page.locator(`#top img[src*='${slug}-sachets']`), `${slug} sachets`).toHaveCount(1);
    }
    expect(await loaded(page, "#top img[src*='red-burn-carton-angle']")).toBe(true);
    await page.goto("/collections/the-lineup");
    await scrollThrough(page);
    for (const slug of FLAVOURS) await expect.poll(() => loaded(page, `article[data-product='${slug}'] img[src*='${slug}-card']`), `lineup ${slug}`).toBe(true);
  });

  test("only the featured hero is preloaded, every photo has explicit width/height, and photos below the fold are lazy", async ({ page }) => {
    await page.goto("/");
    // the one explicit preload: the first slide's LCP image (its background, phone and desktop versions by media query, or its carton when it has no background)
    const pre = (await page.locator('link[rel="preload"][as="image"]').evaluateAll((ls) => ls.map((l) => l.getAttribute("imagesrcset") || l.getAttribute("href") || ""))).filter((p) => !/brand/.test(p));
    expect(pre.length).toBeGreaterThanOrEqual(1);
    expect(pre.length).toBeLessThanOrEqual(2);
    for (const p of pre) expect(p).toMatch(/red-burn/);
    const imgs = await page.locator("img[src*='/images/products/']").evaluateAll((els) =>
      (els as HTMLImageElement[]).map((i) => ({ src: i.getAttribute("src")!, w: i.getAttribute("width"), h: i.getAttribute("height"), loading: i.getAttribute("loading"), fetchpriority: i.getAttribute("fetchpriority") })),
    );
    expect(imgs.length).toBeGreaterThanOrEqual(6); // the 3 hero cartons and their sachets (the home page has no lineup photos or ingredients bands any more)
    for (const i of imgs) {
      expect(i.w, i.src).toBe(String(metaOf(i.src).width));
      expect(i.h, i.src).toBe(String(metaOf(i.src).height));
    }
    const first = imgs.find((i) => i.src.includes("red-burn-carton-angle"))!;
    expect(first.loading).toBe("eager");
    expect(first.fetchpriority).toBe("high");
    for (const i of imgs.filter((x) => x !== first)) expect(i.loading, i.src).toBe("lazy");
  });

  test("no pouch picture is ever requested, and the old files are gone", async ({ page }) => {
    const urls = spyRequests(page);
    for (const url of ["/", "/collections/the-lineup", "/products/red-burn", "/products/gold", "/products/creatine"]) {
      await page.goto(url);
      await scrollThrough(page);
    }
    expect(urls.filter((u) => /pouch|flat-lay|sachet-open|-ingredients-/.test(u))).toEqual([]);
    for (const f of ["gold/gold-pouch-hero-1080.webp", "red-burn/red-burn-pouch-hero-1080.avif", "creatine/creatine-flat-lay-1080.webp"]) expect((await page.request.get(`/images/products/${f}`)).status(), f).toBe(404);
  });
});

for (const slug of ["gold", "creatine"] as const) {
  test.describe(`${NAME[slug]} product page`, () => {
    const cfg = products.find((p) => p.slug === slug)!;

    test("the gallery has all its saved photos with their alt text, width/height, and the first one prioritised", async ({ page }) => {
      await page.goto(`/products/${slug}`);
      const imgs = await page.locator(`img[src*='/images/products/${slug}/']`).evaluateAll((els) =>
        (els as HTMLImageElement[]).map((i) => ({ src: i.getAttribute("src")!, alt: i.alt, w: i.getAttribute("width"), h: i.getAttribute("height"), loading: i.getAttribute("loading") })),
      );
      for (const im of galleryPhotos(cfg)) expect(imgs.some((i) => i.src.startsWith(im.src) && i.alt === im.alt), im.src).toBe(true);
      for (const i of imgs) {
        expect(i.w, i.src).toBe(String(metaOf(i.src).width));
        expect(i.h, i.src).toBe(String(metaOf(i.src).height));
      }
      expect(imgs[0].loading).toBe("eager"); // the gallery's first photo
      expect(imgs.some((i) => /pouch|flat-lay/.test(i.src))).toBe(false);
      expect(await productPreloads(page)).toEqual([]); // the only product-photo preload is the home hero
      await scrollThrough(page);
      for (const im of galleryPhotos(cfg)) {
        const sel = `img[src^='${im.src}-']`;
        await page.locator(sel).first().scrollIntoViewIfNeeded();
        await expect.poll(() => loaded(page, sel), { message: im.src, timeout: 10_000 }).toBe(true);
      }
    });

    test("on a phone the gallery swipes (scroll-snap) and its controls are large tap targets", async ({ browser }) => {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
      const page = await ctx.newPage();
      await page.goto(`/products/${slug}`);
      const track = page.locator("[class*='snap-x']").first();
      await expect(track).toBeVisible();
      expect(await track.evaluate((el) => getComputedStyle(el).scrollSnapType)).toMatch(/x/);
      const before = await track.evaluate((el) => el.scrollLeft);
      await track.evaluate((el) => el.scrollBy({ left: el.clientWidth, behavior: "instant" as ScrollBehavior }));
      await page.waitForTimeout(400);
      expect(await track.evaluate((el) => el.scrollLeft)).toBeGreaterThan(before + 100); // moved to the next photo
      // every button in the gallery area (zoom, dots, thumbnails) is at least 44 x 44
      const small = await page.locator("main button:visible").evaluateAll((els) =>
        (els as HTMLElement[]).filter((b) => b.closest("[class*='snap-x']")?.parentElement || b.getAttribute("aria-label")?.match(/zoom|photo|slide|image/i)).map((b) => ({ label: b.getAttribute("aria-label") ?? b.innerText, w: b.getBoundingClientRect().width, h: b.getBoundingClientRect().height })).filter((b) => b.w < 44 || b.h < 44),
      );
      expect(small).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
      await ctx.close();
    });

    test("nutrition, ingredients and allergens stay as TBC placeholders", async ({ page }) => {
      await page.goto(`/products/${slug}`);
      const text = await page.locator("body").innerText();
      expect(text).toMatch(/TBC/);
      expect(text).not.toMatch(/ingredients?:\s*(honey|vanilla|creatine)/i);
    });
  });
}

test.describe("what the photos cost on a phone", () => {
  for (const url of ["/", "/products/gold"]) {
    test(`${url}: image bytes on a 390px screen, 2x pixel density`, async ({ browser }) => {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
      const page = await ctx.newPage();
      await page.goto(url);
      await scrollThrough(page);
      const rows = await page.evaluate(() =>
        performance
          .getEntriesByType("resource")
          .filter((e) => /\/images\/products\//.test(e.name))
          .map((e) => ({ file: e.name.split("/").pop()!, kb: Math.round(((e as PerformanceResourceTiming).transferSize || (e as PerformanceResourceTiming).encodedBodySize) / 1024) })),
      );
      const total = rows.reduce((n, r) => n + r.kb, 0);
      fs.mkdirSync(path.join(ROOT, "test-results"), { recursive: true });
      const file = path.join(ROOT, "test-results/image-weight.json");
      const prev = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {};
      prev[url] = { totalKB: total, images: rows };
      fs.writeFileSync(file, JSON.stringify(prev, null, 2));
      expect(rows.length).toBeGreaterThan(0);
      expect(rows.every((r) => r.file.endsWith(".avif") || r.file.endsWith(".webp"))).toBe(true); // modern formats only
      expect(rows.every((r) => !/-1600\./.test(r.file))).toBe(true); // a phone never downloads the 1600 px size
      expect(total, `${url} images`).toBeLessThan(url === "/" ? 1500 : 1200); // KB
      await ctx.close();
    });
  }
});
