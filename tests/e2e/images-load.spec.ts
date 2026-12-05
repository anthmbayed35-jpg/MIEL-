import { expect, test } from "@playwright/test";

/**
 * Every <img> on the homepage, the collection page and a product page must actually load (naturalWidth > 0), and the new carton-era
 * files in /media/products and the slideshow backgrounds must answer 200 as webp. Lazy images are scrolled into view first.
 */
test.setTimeout(120_000);

const PAGES = ["/", "/collections/the-lineup", "/products/red-burn", "/products/gold", "/products/creatine"];

for (const url of PAGES) {
  test(`no broken images on ${url}`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(url);
    const h = await page.evaluate(() => document.body.scrollHeight);
    for (let y = 0; y < h; y += 500) {
      await page.evaluate((v) => window.scrollTo(0, v), y);
      await page.waitForTimeout(60);
    }
    await page.waitForTimeout(800);
    const bad = await page.evaluate(() =>
      [...document.images].filter((i) => (i.currentSrc || i.src) && i.complete && i.naturalWidth === 0).map((i) => i.currentSrc || i.src),
    );
    expect(bad, `broken images on ${url}`).toEqual([]);
  });
}

test("the installed packaging files are served as webp", async ({ request }) => {
  for (const slug of ["red-burn", "gold", "creatine"]) {
    for (const f of [`/media/products/${slug}/${slug}-sachets.webp`, `/media/products/${slug}/${slug}-gallery-3.webp`, `/media/lifestyle/${slug}-1-16x9.webp`, `/media/lifestyle/${slug}-1-4x5.webp`]) {
      const r = await request.get(f);
      expect(r.status(), f).toBe(200);
      expect(r.headers()["content-type"], f).toContain("image/webp");
    }
  }
});
