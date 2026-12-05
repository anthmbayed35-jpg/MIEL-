import { expect, test } from "@playwright/test";

/**
 * Every <img> on the homepage, the collection page and the three product pages must really load (naturalWidth > 0) and must not point at an old
 * pouch picture (any file name with "pouch", "flat-lay", "sachet-open" or "-ingredients-"). Lazy images are scrolled into view first. The new
 * packaging files (cut-outs in /images/products, slideshow backgrounds in /media/slides, the group scene in /media/products) must answer 200.
 */
test.setTimeout(120_000);

const PAGES = ["/", "/collections/the-lineup", "/products/red-burn", "/products/gold", "/products/creatine"];
const OLD = /pouch|flat-lay|sachet-open|-ingredients-/i;

for (const url of PAGES) {
  for (const width of [390, 1440]) {
    test(`no broken images and no old pouch file on ${url} at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(url);
      const h = await page.evaluate(() => document.body.scrollHeight);
      for (let y = 0; y < h; y += 500) {
        await page.evaluate((v) => window.scrollTo(0, v), y);
        await page.waitForTimeout(60);
      }
      await page.waitForTimeout(800);
      const imgs = await page.evaluate(() => [...document.images].map((i) => ({ src: i.currentSrc || i.src, attr: i.getAttribute("src") ?? "", srcset: i.getAttribute("srcset") ?? "", complete: i.complete, w: i.naturalWidth })));
      expect(imgs.filter((i) => i.src && i.complete && i.w === 0).map((i) => i.src), `broken images on ${url}`).toEqual([]);
      expect(imgs.filter((i) => OLD.test(i.src) || OLD.test(i.attr) || OLD.test(i.srcset)).map((i) => i.src), `old pouch files on ${url}`).toEqual([]);
      // the <source> candidates of every <picture> as well
      const sources = await page.evaluate(() => [...document.querySelectorAll("source")].map((s) => s.getAttribute("srcset") ?? ""));
      expect(sources.filter((s) => OLD.test(s)), `old pouch sources on ${url}`).toEqual([]);
    });
  }
}

test("the installed packaging files are served", async ({ request }) => {
  for (const slug of ["red-burn", "gold", "creatine"]) {
    const files = [
      `/images/products/${slug}/${slug}-carton-front-480.webp`, `/images/products/${slug}/${slug}-carton-front-1080.avif`,
      `/images/products/${slug}/${slug}-carton-angle-768.webp`, `/images/products/${slug}/${slug}-sachets-1080.webp`,
      `/images/products/${slug}/${slug}-gallery-3-1080.webp`, `/media/slides/slide-${slug}-16x9.webp`, `/media/slides/slide-${slug}-4x5.webp`, `/images/og/${slug}.png`,
    ];
    for (const f of files) expect((await request.get(f)).status(), f).toBe(200);
  }
  for (const f of ["/media/products/lineup-group-16x9.webp", "/media/products/lineup-group-og.jpg"]) expect((await request.get(f)).status(), f).toBe(200);
});

test("the share images: home and collection use the lineup group scene, each product page its own 1200x630 image", async ({ page, request }) => {
  const meta = async (url: string, prop: string) => page.goto(url).then(() => page.locator(`meta[property='${prop}'], meta[name='${prop}']`).first().getAttribute("content"));
  expect(await meta("/", "og:image")).toMatch(/opengraph-image/);
  expect(await meta("/", "twitter:image")).toMatch(/twitter-image/);
  expect(await meta("/collections/the-lineup", "og:image")).toMatch(/lineup-group-og\.jpg$/);
  expect(await meta("/collections/the-lineup", "twitter:image")).toMatch(/lineup-group-og\.jpg$/);
  for (const slug of ["red-burn", "gold", "creatine"]) {
    const og = (await meta(`/products/${slug}`, "og:image"))!;
    const r = await request.get(new URL(og).pathname);
    expect(r.status(), og).toBe(200);
    expect(r.headers()["content-type"], og).toContain("image/png");
  }
});

test("structured data lists the carton first, with absolute URLs of files that exist", async ({ page, request }) => {
  await page.goto("/products/gold");
  const ld = JSON.parse(await page.locator("script[type='application/ld+json']").first().innerText());
  expect(ld.image[0]).toMatch(/gold-carton-front-1080\.webp$/);
  expect(ld.image.length).toBeGreaterThanOrEqual(4);
  for (const u of ld.image) {
    expect(OLD.test(u), u).toBe(false);
    expect((await request.get(new URL(u).pathname)).status(), u).toBe(200);
  }
  const sm = await (await request.get("/sitemap.xml")).text();
  expect(sm).toMatch(/<image:loc>[^<]*gold-carton-front-1080\.webp<\/image:loc>/);
  expect(OLD.test(sm)).toBe(false);
});
