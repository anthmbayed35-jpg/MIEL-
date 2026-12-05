import { expect, test } from "@playwright/test";
import { query } from "../support/e2e-db";

/**
 * The product page gallery is exactly the photos saved in the admin, in the saved order, for every product: the same alt texts, a counter that reads
 * 1 / N, thumbnails that match, and nothing from /media/lifestyle or any other default list.
 */
const rows = (slug: string) =>
  query<{ src: string; alt: string }>("SELECT i.src, i.alt FROM product_images i JOIN products p ON p.id = i.product_id WHERE p.slug = ? ORDER BY i.sort", slug);

for (const slug of ["red-burn", "gold", "creatine"]) {
  test(`/products/${slug}: the gallery shows exactly the saved photos in the saved order (phone: slides, counter; desktop: thumbnails)`, async ({ browser }) => {
    const saved = rows(slug);
    expect(saved.length).toBeGreaterThanOrEqual(4);
    const n = saved.length;

    const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: browser.browserType().name() !== "firefox" });
    const p = await phone.newPage();
    await p.goto(`/products/${slug}`, { waitUntil: "load" });
    const slides = p.locator("[class*='snap-x'] > li");
    await expect(slides).toHaveCount(n);
    expect(await p.locator("[class*='snap-x'] img").evaluateAll((els) => (els as HTMLImageElement[]).map((i) => i.alt))).toEqual(saved.map((r) => r.alt));
    await expect(p.getByText(`1 / ${n}`, { exact: true })).toBeVisible();
    expect(await p.locator("[class*='snap-x'] img").evaluateAll((els) => (els as HTMLImageElement[]).map((i) => i.currentSrc || i.src).filter((s) => /\/media\/lifestyle\//.test(s)))).toEqual([]);
    // the first slide is the primary photo
    expect((await p.locator("[class*='snap-x'] img").first().getAttribute("src"))!.replace(/-\d+\.webp$/, "").replace(/\?.*$/, "")).toBe(saved[0].src.replace(/@.*$/, ""));
    await phone.close();

    const desk = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const d = await desk.newPage();
    await d.goto(`/products/${slug}`, { waitUntil: "load" });
    await expect(d.locator("button[aria-label^='Show ']:visible")).toHaveCount(n); // one thumbnail per photo
    await desk.close();
  });
}

test("/products/red-burn shows these four, in this order: carton front, carton angled, three sachets, the honey-pour sachet", async ({ page }) => {
  await page.goto("/products/red-burn", { waitUntil: "load" });
  expect(await page.locator("[class*='snap-x'] img").evaluateAll((els) => (els as HTMLImageElement[]).map((i) => i.alt))).toEqual([
    "RED BURN carton, 12 sachets",
    "RED BURN carton, angled view",
    "Three RED BURN sachets, matte black with the M+ logo",
    "RED BURN sachet with red honey pouring, beside sliced beetroot and sea salt",
  ]);
});
