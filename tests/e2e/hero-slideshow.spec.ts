import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { E2E_PASSWORD, ROOT, USERS } from "../support/e2e-env";
import { exec, one } from "../support/e2e-db";

/**
 * THE HERO SLIDESHOW (storefront) and its admin editor on a real production build: three default slides, one slide, autoplay + pause on
 * hover/focus, reduced motion, arrow keys, swipe, dots; the editor saves, uploads a cut-out and shows previews. Screenshots (390/768/1440, each
 * default slide, and the editor on a phone and a desktop) go to ./qa-screenshots/hero (git-ignored).
 */
test.describe.configure({ mode: "serial" });
const SHOTS = path.join(ROOT, "qa-screenshots", "hero");
fs.mkdirSync(SHOTS, { recursive: true });

let ip = 40;
const ctxFor = (browser: Browser, w: number, h: number, extra: Record<string, unknown> = {}) =>
  browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 700, extraHTTPHeaders: { "x-forwarded-for": `198.51.101.${ip++}` }, ...extra });

const slide = (id: string, name: string, extra: Record<string, unknown> = {}) => ({
  id, name, enabled: true, bg: null, bgPhone: null, video: null, poster: null, overlay: "dark", opacity: 60, headline: `${name}\nHONEY FOR WORK`, headlineColor: "off-white",
  product: "/images/products/gold/gold-carton-angle", productKind: "cutout", productAlt: "", second: null, secondKind: "photo", position: "center", tilt: -8, text: "A short line.", buttonLabel: `SHOP ${name}`, buttonHref: "/products/gold", pill: "", ...extra,
});
function setRecord(slides: unknown[], settings: Record<string, unknown> = {}) {
  exec("DELETE FROM pages_content WHERE key = 'hero_slides'");
  exec("INSERT INTO pages_content (key, value, version, updated_at) VALUES ('hero_slides', ?, 1, ?)", JSON.stringify({ settings: { autoplay: true, seconds: 3, transition: "fade", arrows: true, dots: true, ...settings }, slides }), new Date().toISOString());
}
const clearRecord = () => exec("DELETE FROM pages_content WHERE key = 'hero_slides'");
const active = (page: Page) => page.locator("#top .hs-slide[data-active]");
const activeIndex = (page: Page) => page.evaluate(() => [...document.querySelectorAll("#top .hs-slide")].findIndex((s) => s.hasAttribute("data-active")));

test.afterEach(() => clearRecord());

test("three default slides: RED BURN, GOLD, CREATINE with the agreed headlines, buttons and links, at 390, 768 and 1440 (screenshots)", async ({ browser }) => {
  const expected = [
    { head: /RED BURN/, tag: /HONEY FOR ENDURANCE/, btn: "SHOP RED BURN", href: "/products/red-burn" },
    { head: /GOLD/, tag: /HONEY FOR ENERGY AND FOCUS|ENERGY AND FOCUS/, btn: "SHOP GOLD", href: "/products/gold" },
    { head: /CREATINE/, tag: /HONEY FOR STRENGTH/, btn: "SHOP CREATINE", href: "/products/creatine" },
  ];
  for (const [w, h] of [[390, 844], [768, 1024], [1440, 900]]) {
    const ctx = await ctxFor(browser, w, h);
    const page = await ctx.newPage();
    await page.goto("/");
    await page.waitForTimeout(800);
    const region = page.locator("#top");
    await expect(region).toHaveAttribute("role", "region");
    await expect(region).toHaveAttribute("aria-roledescription", "carousel");
    await expect(region.locator(".hs-slide")).toHaveCount(3);
    await expect(region.locator("h1")).toHaveCount(1);
    for (let i = 0; i < 3; i++) {
      await page.evaluate((k) => (document.querySelectorAll<HTMLButtonElement>('#top button[aria-label^="Go to slide"]')[k]).click(), i);
      await expect(page.locator("#top .hs-slide").nth(i)).toHaveAttribute("data-active", "");
      const s = active(page);
      await expect(s).toContainText(expected[i].head);
      await expect(s).toContainText(expected[i].tag);
      await expect(s.getByRole("link", { name: expected[i].btn })).toHaveAttribute("href", expected[i].href);
      await expect(s).toHaveAttribute("aria-label", new RegExp(`^${i + 1} of 3`));
      await page.waitForTimeout(800);
      await page.mouse.move(0, 0);
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
      await page.screenshot({ path: path.join(SHOTS, `slide${i + 1}-${w}.png`) });
    }
    const hs = await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
    expect(hs, "no horizontal scroll").toBe(true);
    await ctx.close();
  }
});

test("autoplay advances, pauses on hover and with the pause button, and arrow keys and swipe move the slides", async ({ browser }) => {
  setRecord([slide("a", "ONE"), slide("b", "TWO"), slide("c", "THREE")], { seconds: 3 });
  const ctx = await ctxFor(browser, 1440, 900);
  const page = await ctx.newPage();
  await page.goto("/");
  await page.waitForTimeout(500);
  expect(await activeIndex(page)).toBe(0);
  await expect.poll(() => activeIndex(page), { timeout: 8000 }).toBe(1); // 3 s per slide
  // hover pauses: the progress animation stops and the slide stays
  await page.locator("#top").hover({ position: { x: 700, y: 300 } });
  await expect(page.locator("#top .hs-fill")).toHaveCSS("animation-play-state", "paused");
  const held = await activeIndex(page);
  await page.waitForTimeout(4500);
  expect(await activeIndex(page)).toBe(held);
  await page.mouse.move(0, 0);
  await expect(page.locator("#top .hs-fill")).toHaveCSS("animation-play-state", "running");
  // pause button
  await page.getByRole("button", { name: "Pause slideshow" }).click();
  await page.mouse.move(0, 0);
  const frozen = await activeIndex(page);
  await page.waitForTimeout(4500);
  expect(await activeIndex(page)).toBe(frozen);
  await page.getByRole("button", { name: "Play slideshow" }).click();
  // keyboard: arrows on a focused control
  await page.getByRole("button", { name: "Next slide" }).focus();
  const k0 = await activeIndex(page);
  await page.keyboard.press("ArrowRight");
  expect(await activeIndex(page)).toBe((k0 + 1) % 3);
  await page.keyboard.press("ArrowLeft");
  expect(await activeIndex(page)).toBe(k0);
  await ctx.close();

  // swipe on a phone (touch pointer events)
  const m = await ctxFor(browser, 390, 844);
  const phone = await m.newPage();
  await phone.goto("/");
  await phone.waitForTimeout(500);
  const swipe = (from: number, to: number) =>
    phone.evaluate(([a, b]) => {
      const el = document.querySelector("#top .hs-slide[data-active] p, #top .hs-slide[data-active] h1")!;
      const fire = (type: string, x: number) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerType: "touch", clientX: x, clientY: 300, isPrimary: true }));
      fire("pointerdown", a);
      fire("pointerup", b);
    }, [from, to]);
  await swipe(300, 100); // swipe left = next
  expect(await activeIndex(phone)).toBe(1);
  await swipe(100, 300); // swipe right = previous
  expect(await activeIndex(phone)).toBe(0);
  await m.close();
});

test("reduced motion: no autoplay, no progress animation, no pause button; arrows still work", async ({ browser }) => {
  setRecord([slide("a", "ONE"), slide("b", "TWO")], { seconds: 3 });
  const ctx = await ctxFor(browser, 1440, 900, { reducedMotion: "reduce" });
  const page = await ctx.newPage();
  await page.goto("/");
  await page.waitForTimeout(4500);
  expect(await activeIndex(page)).toBe(0);
  await expect(page.locator("#top .hs-fill[data-run]")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Pause slideshow/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Next slide" }).click();
  expect(await activeIndex(page)).toBe(1);
  await ctx.close();
});

test("one enabled slide: no arrows, dots, pause button or autoplay; disabled slides never show", async ({ browser }) => {
  setRecord([slide("a", "ONLY"), slide("b", "HIDDEN", { enabled: false })]);
  const ctx = await ctxFor(browser, 390, 844);
  const page = await ctx.newPage();
  await page.goto("/");
  await page.waitForTimeout(3500);
  await expect(page.locator("#top .hs-slide")).toHaveCount(1);
  await expect(page.locator("#top button")).toHaveCount(0);
  await expect(page.locator("#top")).not.toContainText("HIDDEN");
  await ctx.close();
});

test("an uploaded video is not requested until its slide is active and the visitor interacts (phones)", async ({ browser }) => {
  setRecord([slide("a", "ONE"), slide("b", "TWO", { video: "/uploads/hero-00000000-0000-0000-0000-000000000000.mp4" })], { autoplay: false });
  const ctx = await ctxFor(browser, 390, 844);
  const page = await ctx.newPage();
  const reqs: string[] = [];
  page.on("request", (r) => r.url().includes("hero-0000") && reqs.push(r.url()));
  await page.goto("/");
  await page.waitForTimeout(1500);
  await expect(page.locator("#top video")).toHaveCount(0);
  expect(reqs).toEqual([]);
  await ctx.close();
});

async function signIn(page: Page) {
  await page.goto("/admin/login");
  await page.locator("input[name=email]").fill(USERS.owner.email);
  await page.locator("input[name=password]").fill(E2E_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/admin(\?.*)?$/);
}

test("admin editor: defaults shown, edit + upload a cut-out + save, live on the home page; screenshots on desktop and phone", async ({ browser }) => {
  const ctx = await ctxFor(browser, 1440, 1000);
  const page = await ctx.newPage();
  await signIn(page);
  await page.goto("/admin/storefront/hero");
  await expect(page.getByText("These are the three default slides")).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "RED BURN" }).first()).toBeVisible();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: path.join(SHOTS, "admin-editor-1440.png"), fullPage: true });

  // upload a transparent cut-out to the selected slide (RED BURN)
  const png = await sharp({ create: { width: 900, height: 1100, channels: 4, background: { r: 200, g: 20, b: 60, alpha: 0.6 } } }).png().toBuffer();
  const field = page.locator("label", { hasText: "Product image (transparent PNG or WebP cut-out" }).locator("input[type=file]");
  const up = page.waitForResponse((r) => r.url().includes("/admin/api/hero-upload"));
  await field.setInputFiles({ name: "cutout.png", mimeType: "image/png", buffer: png });
  const res = await up;
  expect(res.status(), await res.text()).toBe(200);
  await page.waitForTimeout(500);
  await page.getByLabel("Product image alt text").fill("RED BURN carton cut-out");
  await page.getByRole("textbox", { name: "Headline" }).fill("RED BURN\nHONEY FOR ENDURANCE");
  // validation shows live: a forbidden word blocks the save
  await page.getByLabel("Bottom text", { exact: false }).first().fill("Boost your run");
  await expect(page.getByLabel("Problems to fix")).toContainText("not allowed");
  await page.getByLabel("Bottom text", { exact: false }).first().fill("Fast-digesting honey carbs.");
  await page.getByRole("button", { name: "Save slideshow" }).click();
  await expect(page.getByText("Slideshow saved")).toBeVisible();
  const row = one<{ value: string; version: number }>("SELECT value, version FROM pages_content WHERE key = 'hero_slides'")!;
  const rec = JSON.parse(row.value);
  expect(rec.slides).toHaveLength(3);
  expect(rec.slides[0].product).toMatch(/^\/uploads\/[0-9a-f-]{36}@/);
  expect(rec.slides[0].productKind).toBe("cutout");
  const files = fs.readdirSync(path.join(ROOT, ".data-e2e", "uploads")).filter((f) => rec.slides[0].product.includes(f.split("-")[0]));
  expect(files.length).toBeGreaterThan(0);
  expect(one<{ c: number }>("SELECT COUNT(*) c FROM audit_log WHERE action = 'hero_slides_update'")!.c).toBeGreaterThanOrEqual(1);

  // live on the storefront, with the uploaded cut-out as the first slide's product
  const shop = await ctxFor(browser, 1440, 900);
  const home = await shop.newPage();
  await home.goto("/");
  await expect(home.locator("#top .hs-slide[data-active] .hs-main img")).toHaveAttribute("src", /\/uploads\/[0-9a-f-]{36}-(480|768|1080)\.webp/);
  expect((await home.request.get(new URL(await home.locator("#top .hs-slide[data-active] .hs-main img").getAttribute("src") as string, home.url()).href)).status()).toBe(200);
  await home.screenshot({ path: path.join(SHOTS, "uploaded-cutout-1440.png") });
  await shop.close();
  await ctx.close();

  // phone
  const m = await ctxFor(browser, 390, 844, { isMobile: true });
  const phone = await m.newPage();
  await signIn(phone);
  await phone.goto("/admin/storefront/hero");
  await expect(phone.getByRole("button", { name: "Save slideshow" })).toBeVisible();
  // the admin root clips sideways overflow, so measure the cards and the preview frames themselves
  const wide = await phone.evaluate(() => [...document.querySelectorAll(".admin-card, iframe, form button")].filter((e) => e.getBoundingClientRect().right > window.innerWidth + 1).map((e) => e.className || e.tagName));
  expect(wide, "nothing in the editor sticks out past a 390px phone").toEqual([]);
  await phone.waitForTimeout(1500);
  await phone.screenshot({ path: path.join(SHOTS, "admin-editor-390.png"), fullPage: true });
  await m.close();
});
