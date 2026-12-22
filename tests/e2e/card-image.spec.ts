import path from "node:path";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { E2E_PASSWORD, ROOT, USERS } from "../support/e2e-env";
import { exec, one } from "../support/e2e-db";
import { installProbes, settle } from "../support/mobile-audit";

/**
 * The product cards (home lineup and THE LINEUP): one straight full-bleed picture, never rotated or skewed, no 404, no layout shift, no sideways
 * scroll, and the admin's "Card image" choice. CARD_SHOTS=1 saves screenshots to .scratch/cards.
 */
test.describe.configure({ mode: "default" });
test.setTimeout(180_000);

const PAGES = [["home", "/"], ["lineup", "/collections/the-lineup"]] as const;
const SIZES = [[360, 780], [390, 844], [412, 915], [768, 1024], [1440, 900]] as const;
let ip = 20;
const ctxFor = (browser: Browser, w: number, h: number, reducedMotion: "reduce" | "no-preference" = "no-preference") =>
  browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 800, isMobile: w < 500, deviceScaleFactor: w < 500 ? 2 : 1, reducedMotion, extraHTTPHeaders: { "x-forwarded-for": `198.51.109.${ip++}` } });
const cards = (page: Page) => page.locator(".product-card");

/** Every card element, its picture, its wrappers and everything above it up to <body> that rotates or skews. */
const tilted = (page: Page) =>
  page.evaluate(() => {
    const bad: string[] = [];
    for (const card of document.querySelectorAll(".product-card")) {
      const media = card.querySelector("[data-card-media]")!;
      const above: Element[] = [];
      for (let e = card.parentElement; e && e !== document.body; e = e.parentElement) above.push(e);
      for (const el of [card, ...above, media, ...media.querySelectorAll("*")]) {
        const s = getComputedStyle(el);
        const m = s.transform === "none" ? null : new DOMMatrixReadOnly(s.transform);
        if ((m && (Math.abs(m.b) > 0.0001 || Math.abs(m.c) > 0.0001)) || (s.rotate && s.rotate !== "none")) bad.push(`${el.tagName}.${el.getAttribute("class")}: ${s.transform} ${s.rotate}`);
      }
    }
    return bad;
  });

for (const [name, url] of PAGES)
  for (const [w, h] of SIZES)
    test(`${name} at ${w}px: straight full-bleed cards, a matched set, loaded, no shift, no sideways scroll`, async ({ browser }) => {
      const ctx = await ctxFor(browser, w, h);
      const page = await ctx.newPage();
      const missing: string[] = [];
      page.on("response", (r) => {
        if (r.status() >= 400) missing.push(`${r.status()} ${r.url()}`);
      });
      await installProbes(page);
      await page.goto(url, { waitUntil: "load" });
      await settle(page);
      await expect(cards(page)).toHaveCount(3);
      const boxes: { media: number[]; card: number }[] = [];
      for (let i = 0; i < 3; i++) {
        const card = cards(page).nth(i);
        await card.scrollIntoViewIfNeeded();
        await page.waitForTimeout(900); // the card's entrance (600 ms) has finished before it is measured
        const img = card.locator("[data-card-media] img");
        await expect.poll(() => img.evaluate((e: HTMLImageElement) => e.complete && e.naturalWidth > 0)).toBe(true);
        expect(await img.evaluate((e) => getComputedStyle(e).objectFit)).toBe("cover");
        const c = (await card.boundingBox())!;
        const m = (await card.locator("[data-card-media] > span").first().boundingBox())!;
        // edge to edge (inside the 1px card border), 4:5, at the top
        expect(Math.abs(m.width - (c.width - 2))).toBeLessThan(1.5);
        expect(Math.abs(m.y - (c.y + 1))).toBeLessThan(1.5);
        expect(Math.abs(m.width / m.height - 0.8)).toBeLessThan(0.01);
        boxes.push({ media: [m.width, m.height], card: c.width });
      }
      for (const b of boxes) expect(Math.abs(b.media[0] - boxes[0].media[0])).toBeLessThan(1.5);
      expect(await tilted(page)).toEqual([]);
      await cards(page).first().hover();
      await page.waitForTimeout(1100);
      expect(await tilted(page)).toEqual([]);
      expect(await page.evaluate(() => (window as unknown as { __cls: number }).__cls)).toBeLessThanOrEqual(0.02);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      expect(missing).toEqual([]);
      if (process.env.CARD_SHOTS) {
        await page.mouse.move(0, 0);
        await page.waitForTimeout(1100);
        const list = cards(page).first().locator("xpath=ancestor::ul[1]");
        await list.scrollIntoViewIfNeeded();
        await list.screenshot({ path: path.join(ROOT, ".scratch", "cards", `${name}-${w}.png`), animations: "disabled" });
        if (w < 500) for (let i = 0; i < 3; i++) await cards(page).nth(i).screenshot({ path: path.join(ROOT, ".scratch", "cards", `${name}-${w}-card${i + 1}.png`), animations: "disabled" });
      }
      await ctx.close();
    });

test("hover zooms 1.03 at most, and not at all with reduced motion", async ({ browser }) => {
  for (const [motion, scale] of [["no-preference", 1.03], ["reduce", 1]] as const) {
    const ctx = await ctxFor(browser, 1440, 900, motion);
    const page = await ctx.newPage();
    await page.goto("/collections/the-lineup", { waitUntil: "load" });
    await cards(page).first().locator("[data-card-media]").hover();
    await page.waitForTimeout(1200);
    const got = await cards(page).first().locator(".card-zoom").evaluate((e) => {
      const t = getComputedStyle(e).transform;
      return t === "none" ? 1 : new DOMMatrixReadOnly(t).a;
    });
    expect(got, motion).toBeCloseTo(scale, 3);
    await ctx.close();
  }
});

test("admin: the Card image choice (another photo, focal point, back to the studio card) shows on the store", async ({ browser }) => {
  const product = one<{ id: string; card_src: string }>("SELECT id, card_src FROM products WHERE slug = 'gold'")!;
  const studio = "/images/products/gold/gold-card";
  expect(product.card_src).toBe(studio);
  const ctx = await ctxFor(browser, 390, 844);
  const page = await ctx.newPage();
  const store = await ctx.newPage();
  const tile = store.locator("article[data-product='gold'] [data-card-media]");
  try {
    await page.goto("/admin/login");
    await page.locator("input[name=email]").fill(USERS.owner.email);
    await page.locator("input[name=password]").fill(E2E_PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL(/\/admin(\?.*)?$/, { timeout: 30_000 });
    await page.goto(`/admin/products/${product.id}`, { waitUntil: "load" });
    const box = page.locator("[data-card-choice]");
    await expect(box.getByRole("button", { name: "Studio card (matched set)" })).toHaveAttribute("aria-pressed", "true");

    // a gallery scene as the card image, with a focal point
    await box.getByRole("button", { name: "Photo 4" }).click();
    const focal = box.locator("[data-card-focal]");
    await focal.scrollIntoViewIfNeeded();
    const f = (await focal.boundingBox())!;
    await page.mouse.click(f.x + f.width * 0.25, f.y + f.height * 0.75);
    await page.getByRole("button", { name: "Save photos" }).click();
    await expect(page.getByText(/card image changed/)).toBeVisible();
    if (process.env.CARD_SHOTS) await box.screenshot({ path: path.join(ROOT, ".scratch", "cards", "admin-390.png") });
    await store.goto("/collections/the-lineup", { waitUntil: "load" });
    await expect(tile.locator("img")).toHaveAttribute("src", /gold-gallery-1/);
    expect(await tile.locator("img").evaluate((e) => getComputedStyle(e).objectPosition)).toMatch(/^2[4-6]% 7[4-6]%$/);

    // a transparent cut-out stands on the studio backdrop, contained
    await box.getByRole("button", { name: "Photo 1" }).click();
    await page.getByRole("button", { name: "Save photos" }).click();
    await expect.poll(() => one<{ card_fit: string }>("SELECT card_fit FROM products WHERE slug = 'gold'")!.card_fit).toBe("contain");
    await store.reload({ waitUntil: "load" });
    await expect(tile).toHaveAttribute("data-card-media", "cutout");
    expect(await tile.locator("img").evaluate((e) => getComputedStyle(e).objectFit)).toBe("contain");

    await box.getByRole("button", { name: "Studio card (matched set)" }).click();
    await page.getByRole("button", { name: "Save photos" }).click();
    await expect.poll(() => one<{ card_src: string }>("SELECT card_src FROM products WHERE slug = 'gold'")!.card_src).toBe(studio);
  } finally {
    exec("UPDATE products SET card_src = ?, card_fit = 'cover', card_focal_x = 50, card_focal_y = 50 WHERE id = ?", studio, product.id);
    await ctx.close();
  }
});
