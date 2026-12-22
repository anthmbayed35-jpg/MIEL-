import fs from "node:fs";
import path from "node:path";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { E2E_PASSWORD, ROOT, USERS } from "../support/e2e-env";
import { exec, one } from "../support/e2e-db";

/**
 * THE SINGLE HERO PICTURE (the default home hero): shown whole at every width, one real button, the whole picture clickable, no carousel controls,
 * and still editable in the admin with the old slides kept switched off. Screenshots go to ./qa-screenshots/hero-main (git-ignored).
 */
test.describe.configure({ mode: "serial" });
const SHOTS = path.join(ROOT, "qa-screenshots", "hero-main");
fs.mkdirSync(SHOTS, { recursive: true });
const clearRecord = () => exec("DELETE FROM pages_content WHERE key = 'hero_slides'");
test.beforeAll(() => clearRecord());
test.afterAll(() => clearRecord());

let ip = 20;
const ctxFor = (browser: Browser, w: number, h: number) => browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 700, extraHTTPHeaders: { "x-forwarded-for": `198.51.104.${ip++}` } });

const measure = (page: Page) =>
  page.evaluate(() => {
    const img = document.querySelector<HTMLImageElement>("#top .hs-art-img")!;
    const r = (e: Element) => e.getBoundingClientRect();
    const i = r(img);
    const b = r(document.querySelector("#top .hs-art-cta .btn")!);
    return {
      file: img.currentSrc.split("/").pop()!,
      fit: getComputedStyle(img).objectFit,
      natural: img.naturalWidth / img.naturalHeight,
      box: i.width / i.height,
      left: i.left,
      right: i.right,
      top: i.top,
      headerBottom: r(document.querySelector(".site-header")!).bottom,
      vw: document.documentElement.clientWidth,
      // the button's place inside the picture, as fractions of it
      bx: [(b.left - i.left) / i.width, (b.right - i.left) / i.width],
      by: [(b.top - i.top) / i.height, (b.bottom - i.top) / i.height],
      buttonHeight: b.height,
      scroll: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    };
  });

for (const [w, h] of [[360, 800], [390, 844], [412, 915], [768, 1024], [1440, 900], [2560, 1440]]) {
  test(`at ${w}px the whole picture shows, the button sits in the empty space and there are no carousel controls`, async ({ browser }) => {
    const ctx = await ctxFor(browser, w, h);
    const page = await ctx.newPage();
    await page.goto("/", { waitUntil: "load" });
    // the only image preloads besides the logos are the two versions of this picture, each for its own screens
    const preloads = (await page.locator('link[rel="preload"][as="image"]').evaluateAll((ls) => ls.map((l) => (l.getAttribute("imagesrcset") || l.getAttribute("href") || "") + " " + (l.getAttribute("media") ?? "")))).filter((p) => !/brand/.test(p));
    expect(preloads).toHaveLength(2);
    for (const p of preloads) expect(p).toMatch(/hero-main-(4x5.*max-width: 767px|16x9.*min-width: 768px)/);
    await expect.poll(() => page.evaluate(() => document.querySelector<HTMLImageElement>("#top .hs-art-img")!.naturalWidth)).toBeGreaterThan(0);
    await page.waitForTimeout(600);
    const m = await measure(page);
    expect(m.file).toMatch(w < 768 ? /^hero-main-4x5(-\d+)?\.(avif|webp)$/ : /^hero-main-16x9(-\d+)?\.(avif|webp)$/);
    expect(m.fit).toBe("contain");
    expect(Math.abs(m.box - m.natural), "the box has the picture's own shape: nothing is cropped").toBeLessThan(0.01);
    expect(m.left).toBeGreaterThanOrEqual(-0.5);
    expect(m.right).toBeLessThanOrEqual(m.vw + 0.5);
    expect(m.scroll).toBeLessThanOrEqual(0);
    if (w < 1200) expect(m.top, "the floating header does not cover the picture").toBeGreaterThanOrEqual(m.headerBottom - 0.5);
    expect(m.buttonHeight).toBeGreaterThanOrEqual(48);
    expect(m.by[1]).toBeLessThanOrEqual(1);
    if (w < 768) expect(m.by[0], "below the cartons").toBeGreaterThan(0.84);
    else {
      expect(m.by[0], "below the words").toBeGreaterThan(0.76);
      expect(m.bx[0], "on the text side, clear of the cartons").toBeGreaterThan(0.6);
    }
    await expect(page.locator("#top .hs-slide")).toHaveCount(1);
    await expect(page.locator("#top button")).toHaveCount(0);
    await expect(page.locator("#top .hs-fill")).toHaveCount(0);
    await expect(page.locator("h1")).toHaveCount(1);
    await expect(page.locator("h1")).toContainText("FUEL THE GRIND");
    await expect(page.locator("#top").getByRole("link", { name: "SHOP THE LINEUP" })).toHaveAttribute("href", "/collections/the-lineup");
    await expect(page.locator("#top").getByRole("link")).toHaveCount(1); // the picture link is hidden from keyboard and screen readers
    await page.screenshot({ path: path.join(SHOTS, `home-${w}.png`) });
    // anywhere on the picture goes to the lineup
    const box = (await page.locator("#top .hs-art-img").boundingBox())!;
    await page.mouse.click(box.x + box.width * 0.25, box.y + box.height * 0.5);
    await page.waitForURL(/\/collections\/the-lineup$/);
    await ctx.close();
  });
}

test("admin: the old slides are listed switched off, can be restored, and the picture slide can be edited", async ({ browser }) => {
  const ctx = await ctxFor(browser, 1440, 1000);
  const page = await ctx.newPage();
  await page.goto("/admin/login");
  await page.locator("input[name=email]").fill(USERS.owner.email);
  await page.locator("input[name=password]").fill(E2E_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/admin(\?.*)?$/);
  await page.goto("/admin/storefront/hero");
  await expect(page.getByLabel("Show Fuel the grind")).toBeChecked();
  for (const n of ["RED BURN", "GOLD", "CREATINE"]) await expect(page.getByLabel(`Show ${n}`)).not.toBeChecked();
  await expect(page.getByLabel("Slide type")).toHaveValue("picture");
  await page.screenshot({ path: path.join(SHOTS, "admin-editor-1440.png"), fullPage: true });

  await page.getByLabel("Button label", { exact: false }).first().fill("SHOP NOW");
  await page.getByLabel("Show GOLD").check();
  await page.getByRole("button", { name: "Save slideshow" }).click();
  await expect(page.getByText("Slideshow saved")).toBeVisible();
  const rec = JSON.parse(one<{ value: string }>("SELECT value FROM pages_content WHERE key = 'hero_slides'")!.value);
  expect(rec.slides.filter((s: { enabled: boolean }) => s.enabled).map((s: { id: string }) => s.id)).toEqual(["hero-main", "default-gold"]);

  const shop = await ctxFor(browser, 390, 844);
  const home = await shop.newPage();
  await home.goto("/");
  await expect(home.locator("#top .hs-slide")).toHaveCount(2);
  await expect(home.locator("#top").getByRole("link", { name: "SHOP NOW" })).toBeVisible();
  await expect(home.getByRole("button", { name: "Next slide" })).toBeVisible();
  await shop.close();
  await ctx.close();
});
