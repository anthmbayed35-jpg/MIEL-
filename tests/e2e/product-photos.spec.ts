import fs from "node:fs";
import path from "node:path";
import { expect, test, type Browser, type Page } from "@playwright/test";
import sharp from "sharp";
import { E2E_PASSWORD, MAINT_URL, ROOT, USERS } from "../support/e2e-env";
import { exec, one, query } from "../support/e2e-db";
import { saveThreeSlides } from "../support/hero-three";

/**
 * ADMIN: the product photo manager (Admin > Products > [product] > Photos), on a throwaway product: upload one or many (progress, warnings), alt text, role,
 * reorder (up / down buttons), swap, set as primary, replace in place, remove (with confirm), focal point, the live preview at phone and desktop widths, one
 * Save (audited, stale-save protected) and what the store shows afterwards; the health card on the dashboard; the Media Library (replace everywhere); the hero
 * editor's swap and "choose existing" controls; and that uploaded files are on the shared volume (a SECOND server process serves them).
 * PHOTO_SHOTS_DIR=name saves screenshots to .scratch/photos/<name>.
 */
test.describe.configure({ mode: "serial" });
test.setTimeout(180_000);

const SLUG = "photo-test";
let PID = "";
let ip = 170;
const ctxFor = (browser: Browser, w: number, h: number) =>
  browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 800, isMobile: w < 500 && browser.browserType().name() !== "firefox", deviceScaleFactor: w < 500 ? 2 : 1, extraHTTPHeaders: { "x-forwarded-for": `198.51.108.${ip++}` } });

async function signIn(page: Page, who: keyof typeof USERS = "owner") {
  await page.goto("/admin/login");
  await page.locator("input[name=email]").fill(USERS[who].email);
  await page.locator("input[name=password]").fill(E2E_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  try {
    await page.waitForURL(/\/admin(\?.*)?$/, { timeout: 20_000 });
  } catch {
    throw new Error(`sign-in as ${who} did not reach the dashboard: ${page.url()} | ${(await page.locator("main, body").first().innerText()).replace(/\s+/g, " ").slice(0, 300)}`);
  }
}
const png = (w: number, h: number, rgb = "#DAFC69", alpha = false) =>
  sharp({ create: { width: w, height: h, channels: alpha ? 4 : 3, background: alpha ? { r: 0, g: 0, b: 0, alpha: 0 } : rgb } }).png().toBuffer();
const file = async (name: string, w: number, h: number, rgb?: string, alpha = false) => ({ name, mimeType: "image/png", buffer: await png(w, h, rgb, alpha) });
const rows = (page: Page) => page.locator("[data-photo-row]");
const dbImages = () => query<{ id: string; src: string; alt: string; kind: string; sort: number; focal_x: number; focal_y: number }>("SELECT id, src, alt, kind, sort, focal_x, focal_y FROM product_images WHERE product_id = ? ORDER BY sort", PID);
const shotsDir = () => (process.env.PHOTO_SHOTS_DIR ? path.join(ROOT, ".scratch", "photos", process.env.PHOTO_SHOTS_DIR) : null);
const openEditor = async (page: Page) => {
  await page.goto(`/admin/products/${PID}`, { waitUntil: "load" });
  await expect(page.getByRole("heading", { name: "Photos" })).toBeVisible();
};
const save = async (page: Page) => {
  await page.getByRole("button", { name: "Save photos" }).click();
};

test.beforeAll(() => {
  PID = `e2e-photo-${Date.now().toString(36)}`;
  exec("INSERT INTO products (id, slug, name, status, glow, descriptor, price_cents) VALUES (?, ?, 'PHOTO TEST', 'draft', 'rgba(184, 20, 62, 0.45)', 'Test Honey', 3000)", PID, SLUG);
});
test.afterAll(() => {
  exec("DELETE FROM product_images WHERE product_id = ?", PID);
  exec("DELETE FROM products WHERE id = ?", PID);
});

test("upload many pictures with progress, warnings for the wrong shape, alt text, reorder, swap, primary, replace, remove, focal point, preview, one save", async ({ browser }) => {
  const ctx = await ctxFor(browser, 1280, 1000);
  const page = await ctx.newPage();
  page.on("dialog", (d) => void d.accept());
  await signIn(page);
  await openEditor(page);
  await expect(rows(page)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Save photos" })).toBeVisible();

  // three pictures at once: a correct 4:5 scene, a wide small one (900x640: two warnings) and a solid-background one that is meant to be a cut-out
  await page.getByLabel("Choose pictures").setInputFiles([await file("a.png", 1080, 1350, "#B8143E"), await file("b.png", 900, 640, "#4DA3FF"), await file("c.png", 1200, 1500, "#F5B400")]);
  await expect(rows(page)).toHaveCount(3);
  await expect(page.locator("[data-photo-row] img").first()).toBeVisible({ timeout: 20_000 });
  await expect.poll(async () => (await page.locator("[role=progressbar]").count()), { timeout: 20_000 }).toBe(0); // every upload finished
  await expect(page.getByRole("status").filter({ hasText: /Unsaved changes/ })).toBeVisible();
  // the wide 900x500 picture is flagged for its role (a gallery scene is 4:5 and 1080 px wide)
  await expect(rows(page).nth(1)).toContainText("Gallery scenes are 4:5");
  await expect(rows(page).nth(1)).toContainText("Only 900px wide");
  await expect(rows(page).nth(0)).not.toContainText("Gallery scenes are 4:5");
  // role = Carton on a picture without a transparent background warns, a transparent cut-out does not
  await page.getByLabel("Role, photo 3").selectOption("carton");
  await expect(rows(page).nth(2)).toContainText("No transparent background");
  await page.getByLabel("Replace, photo 3", { exact: true }).setInputFiles(await file("cut.png", 1400, 1800, "#000000", true));
  await expect(rows(page).nth(2)).not.toContainText("No transparent background", { timeout: 20_000 });

  // alt text, labels and roles
  await page.getByLabel("Alt text, photo 1").fill("PHOTO TEST scene one");
  await page.getByLabel("Alt text, photo 2").fill("PHOTO TEST scene two");
  await page.getByLabel("Alt text, photo 3").fill("PHOTO TEST carton, 12 sachets");

  // reorder with the buttons, set as primary, swap
  await page.getByLabel("Down, photo 1", { exact: true }).click();
  await expect(page.getByLabel("Alt text, photo 1")).toHaveValue("PHOTO TEST scene two");
  await page.getByLabel("Set as primary, photo 3", { exact: true }).click();
  await expect(page.getByLabel("Alt text, photo 1")).toHaveValue("PHOTO TEST carton, 12 sachets");
  await expect(rows(page).first()).toContainText("PRIMARY");
  await page.getByLabel("Swap photo 2 with").selectOption({ label: "photo 3" });
  await page.getByRole("button", { name: "Swap, photo 2", exact: true }).click();
  await expect(page.getByLabel("Alt text, photo 2")).toHaveValue("PHOTO TEST scene one");
  await expect(page.getByLabel("Alt text, photo 3")).toHaveValue("PHOTO TEST scene two");

  // replace in place keeps the position and the alt text
  const before = await rows(page).nth(1).locator("img").first().getAttribute("src");
  await page.getByLabel("Replace, photo 2", { exact: true }).setInputFiles(await file("new.png", 1080, 1350, "#00FF88"));
  await expect.poll(async () => rows(page).nth(1).locator("img").first().getAttribute("src"), { timeout: 20_000 }).not.toBe(before);
  await expect(page.getByLabel("Alt text, photo 2")).toHaveValue("PHOTO TEST scene one");

  // focal point on a scene: tap the picture
  await page.getByLabel("Focal point, photo 2", { exact: true }).click();
  const thumb = rows(page).nth(1).locator(".cursor-crosshair");
  await thumb.click({ position: { x: 20, y: 30 } });
  await expect(rows(page).nth(1)).toContainText(/focal point: 1[0-9]% from the left, 1[0-9]% from the top/);

  // remove with confirm
  await page.getByLabel("Remove, photo 3", { exact: true }).click();
  await expect(rows(page)).toHaveCount(2);
  await page.getByLabel("Choose pictures").setInputFiles(await file("d.png", 1080, 1350, "#8A2BE2"));
  await expect(rows(page)).toHaveCount(3);
  await expect.poll(async () => page.locator("[role=progressbar]").count(), { timeout: 20_000 }).toBe(0);
  await page.getByLabel("Alt text, photo 3").fill("PHOTO TEST scene three");

  // the live preview: the gallery and the lineup card at phone width, then desktop width
  const frame = () => page.frameLocator("iframe[title^='Preview of the PHOTO TEST page']");
  await expect(page.getByText("Preview before saving")).toBeVisible();
  await expect(frame().locator("img").first()).toBeVisible({ timeout: 20_000 });
  await expect(frame().locator("[aria-label='Lineup card']")).toBeVisible();
  await page.getByRole("button", { name: "Desktop 1100" }).click();
  await expect(page.locator("[data-preview=desktop]")).toBeVisible();
  await expect(frame().locator("img").first()).toBeVisible({ timeout: 20_000 });
  const dir = shotsDir();
  if (dir) {
    fs.mkdirSync(dir, { recursive: true });
    await page.locator("[data-preview=desktop]").screenshot({ path: path.join(dir, "preview-desktop.png") });
  }

  // nothing is saved until the one Save
  expect(dbImages()).toHaveLength(0);
  await save(page);
  await expect(page.getByText(/Photos saved \(3 added/)).toBeVisible({ timeout: 20_000 });
  const saved = dbImages();
  expect(saved.map((r) => r.alt)).toEqual(["PHOTO TEST carton, 12 sachets", "PHOTO TEST scene one", "PHOTO TEST scene three"]);
  expect(saved[0].kind).toBe("carton");
  expect(saved[1].focal_x).toBeLessThan(30);
  expect(saved[1].focal_y).toBeLessThan(30);
  expect(one<{ n: number }>("SELECT COUNT(*) n FROM audit_log WHERE action = 'product_images_save' AND entity_id = ?", PID)!.n).toBe(1);
  await page.reload();
  await expect(rows(page)).toHaveCount(3);
  await expect(page.getByLabel("Alt text, photo 1")).toHaveValue("PHOTO TEST carton, 12 sachets");
  await expect(page.getByRole("status").filter({ hasText: "Everything is saved" })).toBeVisible();
  await ctx.close();
});

test("the store follows the primary photo: gallery, collection tile, share image; and the files are on the shared volume (a second server process serves them)", async ({ browser, request }) => {
  exec("UPDATE products SET status = 'active' WHERE id = ?", PID);
  try {
    const imgs = dbImages();
    const upl = imgs.filter((i) => i.src.startsWith("/uploads/"));
    expect(upl.length).toBe(3);
    const id = (src: string) => src.match(/^\/uploads\/([0-9a-f-]{36})/)![1];
    const ctx = await ctxFor(browser, 390, 844);
    const page = await ctx.newPage();
    await page.goto(`/collections/the-lineup`, { waitUntil: "load" });
    await expect(page.locator(`article[data-product='${SLUG}'] img`).first()).toHaveAttribute("src", new RegExp(id(imgs[0].src)));
    await page.goto(`/products/${SLUG}`, { waitUntil: "load" });
    // the gallery follows the saved order: carton cut-out first (fewer than three scenes -> the gallery opens on the carton front), then the scenes
    const first = await page.locator("[class*='snap-x'] img").first().getAttribute("src");
    expect(first).toContain(id(imgs[0].src));
    const alts = await page.locator("[class*='snap-x'] img").evaluateAll((els) => (els as HTMLImageElement[]).map((i) => i.alt));
    expect(alts.slice(0, 3)).toEqual(["PHOTO TEST carton, 12 sachets", "PHOTO TEST scene one", "PHOTO TEST scene three"]);
    // the share image is generated from the primary photo (not the static file of the config)
    const og = await page.locator("meta[property='og:image']").first().getAttribute("content");
    const r = await request.get(new URL(og!).pathname);
    expect(r.status()).toBe(200);
    expect(r.headers()["content-type"]).toContain("image/png");
    // nothing but the saved photos: exactly 3 pictures, none from the lifestyle folder
    const galleryAlts = await page.locator("[class*='snap-x'] img").evaluateAll((els) => (els as HTMLImageElement[]).map((i) => i.alt));
    expect(galleryAlts).toEqual(["PHOTO TEST carton, 12 sachets", "PHOTO TEST scene one", "PHOTO TEST scene three"]);
    expect(await page.locator("[class*='snap-x'] img").evaluateAll((els) => (els as HTMLImageElement[]).filter((i) => /lifestyle/.test(i.src)).length)).toBe(0);
    // reorder in the admin (scene three up), press Save photos, refresh the storefront: it follows, in the same order
    const admin = await ctxFor(browser, 1280, 1000);
    const ap = await admin.newPage();
    await signIn(ap);
    await openEditor(ap);
    await ap.getByLabel("Up, photo 3", { exact: true }).click();
    await expect(ap.getByLabel("Alt text, photo 2")).toHaveValue("PHOTO TEST scene three");
    await save(ap);
    await expect(ap.getByText(/Photos saved \(order changed/)).toBeVisible({ timeout: 20_000 });
    await page.reload({ waitUntil: "load" });
    expect(await page.locator("[class*='snap-x'] img").evaluateAll((els) => (els as HTMLImageElement[]).map((i) => i.alt))).toEqual(["PHOTO TEST carton, 12 sachets", "PHOTO TEST scene three", "PHOTO TEST scene one"]);
    await admin.close();
    // survives a restart: a second server process (the maintenance one shares the same data folder) serves the same files
    for (const i of upl) {
      const u = id(i.src);
      const a = await request.get(`/uploads/${u}-480.webp`);
      const b = await request.get(`${MAINT_URL}/uploads/${u}-480.webp`);
      expect(a.status(), i.src).toBe(200);
      expect(b.status(), `second process ${i.src}`).toBe(200);
      expect((await b.body()).length).toBe((await a.body()).length);
    }
    await ctx.close();
  } finally {
    exec("UPDATE products SET status = 'draft' WHERE id = ?", PID);
  }
});

test("a save from an out-of-date page is refused; the upload route needs a session; the page works on a phone with no sideways scroll", async ({ browser }) => {
  const a = await ctxFor(browser, 1280, 900);
  const b = await ctxFor(browser, 390, 844);
  const pa = await a.newPage();
  const pb = await b.newPage();
  await signIn(pa);
  await signIn(pb, "manager");
  await openEditor(pa);
  await openEditor(pb);
  await pa.getByLabel("Alt text, photo 1").fill("PHOTO TEST carton, edited by the owner");
  await save(pa);
  await expect(pa.getByText(/Photos saved \(1 edited/)).toBeVisible({ timeout: 20_000 });
  await pb.getByLabel("Alt text, photo 1").fill("PHOTO TEST carton, edited by the manager");
  await save(pb);
  await expect(pb.getByText(/changed elsewhere/)).toBeVisible({ timeout: 20_000 });
  expect(dbImages()[0].alt).toBe("PHOTO TEST carton, edited by the owner");
  // the phone view
  await openEditor(pb);
  expect(await pb.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  for (const name of ["Up, photo 2", "Set as primary, photo 2", "Remove, photo 2"]) expect((await pb.getByLabel(name, { exact: true }).boundingBox())!.height).toBeGreaterThanOrEqual(47);
  const dir = shotsDir();
  if (dir) {
    fs.mkdirSync(dir, { recursive: true });
    await pb.screenshot({ path: path.join(dir, "admin-images-390.png"), fullPage: true });
  }
  // not signed in: the upload route refuses (the staff role is refused with 403 in tests/integration/storage.test.ts; the shared staff account is
  // changed by earlier specs, so it is not signed in again here)
  const anon = await ctxFor(browser, 1280, 900);
  expect((await anon.request.post("/admin/api/product-image", { multipart: { file: await file("x.png", 1000, 1000) } })).status()).toBe(401);
  await anon.close();
  await a.close();
  await b.close();
});

test("the dashboard lists a picture that cannot be loaded, and is clean again once it is fixed", async ({ browser }) => {
  const ctx = await ctxFor(browser, 1280, 900);
  const page = await ctx.newPage();
  await signIn(page);
  await page.goto("/admin", { waitUntil: "load" });
  await expect(page.locator("[data-image-health]")).toHaveAttribute("data-image-health", "ok");
  await expect(page.locator("[data-image-health]")).toContainText("pictures resolve");
  exec("INSERT INTO product_images (id, product_id, kind, src, alt, label, sort) VALUES ('e2e-broken', ?, 'extra', '/images/products/gold/gold-pouch-hero', 'old pouch', 'X', 9)", PID);
  try {
    await page.goto("/admin", { waitUntil: "load" });
    const card = page.locator("[data-image-health]");
    await expect(card).toHaveAttribute("data-image-health", "broken");
    await expect(card).toContainText("cannot be loaded");
    await expect(card).toContainText("PHOTO TEST, image 10");
    await expect(card).toContainText("/images/products/gold/gold-pouch-hero");
    await expect(card.getByRole("link", { name: /PHOTO TEST, image 10/ })).toHaveAttribute("href", `/admin/products/${PID}`);
  } finally {
    exec("DELETE FROM product_images WHERE id = 'e2e-broken'");
  }
  await page.goto("/admin", { waitUntil: "load" });
  await expect(page.locator("[data-image-health]")).toHaveAttribute("data-image-health", "ok");
  await ctx.close();
});

test("Media library: lists the pictures and where they are used, and replaces one everywhere", async ({ browser }) => {
  const ctx = await ctxFor(browser, 1280, 900);
  const page = await ctx.newPage();
  page.on("dialog", (d) => void d.accept());
  await signIn(page);
  await page.goto("/admin/media", { waitUntil: "load" });
  await expect(page.getByRole("heading", { name: "Media library" })).toBeVisible();
  const target = dbImages()[1];
  const item = page.locator(`[data-media-item='${target.src}']`);
  await expect(item).toBeVisible();
  await expect(item).toContainText("Product photo: PHOTO TEST, photo 2");
  await expect(page.locator("[data-media-item*='/images/products/gold/gold-carton-front']")).toContainText("BUILT-IN");
  await page.getByRole("button", { name: /^Unused/ }).click();
  await expect(item).toHaveCount(0);
  await page.getByRole("button", { name: /^All/ }).click();
  await page.getByLabel("Replace everywhere: PHOTO TEST, photo 2").setInputFiles(await file("again.png", 1080, 1350, "#FF8800"));
  await expect(page.getByText(/Replaced in 1 product photo/)).toBeVisible({ timeout: 30_000 });
  const after = dbImages()[1];
  expect(after.src).not.toBe(target.src);
  expect(after.alt).toBe(target.alt); // alt text and position stay
  expect(after.sort).toBe(1);
  expect(one<{ n: number }>("SELECT COUNT(*) n FROM audit_log WHERE action = 'media_replace_everywhere'")!.n).toBeGreaterThan(0);
  const dir = shotsDir();
  if (dir) {
    fs.mkdirSync(dir, { recursive: true });
    await page.screenshot({ path: path.join(dir, "media-library-1280.png") });
  }
  await ctx.close();
});

test("hero editor: swap the product and sachets images, swap the backgrounds, and choose an existing picture (nothing is saved)", async ({ browser }) => {
  saveThreeSlides(); // the built slide's fields (product, sachets, backgrounds)
  const ctx = await ctxFor(browser, 1280, 1000);
  const page = await ctx.newPage();
  await signIn(page);
  await page.goto("/admin/storefront/hero", { waitUntil: "load" });
  const payload = async () => JSON.parse((await page.locator("input[name=payload]").inputValue()) as string).slides[0] as { product: string; second: string; bg: string; bgPhone: string };
  const start = await payload();
  expect(start.product).toMatch(/red-burn-carton-angle/);
  expect(start.second).toMatch(/red-burn-sachets/);
  await page.getByRole("button", { name: "Swap with sachets" }).click();
  const swapped = await payload();
  expect([swapped.product, swapped.second]).toEqual([start.second, start.product]);
  await page.getByRole("button", { name: "Swap backgrounds" }).click();
  const bgs = await payload();
  expect([bgs.bg, bgs.bgPhone]).toEqual([start.bgPhone, start.bg]);
  await page.getByLabel(/Choose an existing picture: Product image/).selectOption("/images/products/gold/gold-carton-angle");
  expect((await payload()).product).toBe("/images/products/gold/gold-carton-angle");
  await expect(page.getByLabel(/Choose an existing picture: Product image/)).toBeVisible();
  await ctx.close();
  exec("DELETE FROM pages_content WHERE key = 'hero_slides'");
});
