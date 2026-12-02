import fs from "node:fs";
import path from "node:path";
import { test, type Page } from "@playwright/test";
import { E2E_PASSWORD, ROOT, USERS } from "../support/e2e-env";
import { exec, one } from "../support/e2e-db";
import { chooseLocation } from "../support/location";

/**
 * The 390px screenshots for docs/MOBILE-AUDIT.md (homepage, product page, checkout, admin dashboard, orders list, order detail, product
 * editor, affiliates page, hero slideshow editor). Run with MOBILE_SHOTS_DIR=after (or before) to choose the folder under qa-screenshots/mobile.
 * Skipped unless MOBILE_SHOTS_DIR is set, so it never slows the normal run.
 */
const DIR = process.env.MOBILE_SHOTS_DIR;
test.skip(!DIR, "set MOBILE_SHOTS_DIR to take the 390px screenshots");

async function shot(page: Page, name: string, full = true) {
  const dir = path.join(ROOT, "qa-screenshots", "mobile", DIR!);
  fs.mkdirSync(dir, { recursive: true });
  await page.waitForTimeout(700);
  await page.screenshot({ path: path.join(dir, `${name}.png`), fullPage: full });
}
async function scroll(page: Page) {
  await page.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += 500) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 40));
    }
    window.scrollTo(0, 0);
  });
}

test("390px screenshots", async ({ browser }) => {
  test.setTimeout(240_000);
  if (!one("SELECT 1 FROM affiliates LIMIT 1"))
    exec("INSERT INTO affiliates (id, name, instagram_handle, code, tier, private_token) VALUES (lower(hex(randomblob(16))), 'Shot Tester', 'shot.tester', 'SHOTAUD', 'seed', 'shottoken_' || lower(hex(randomblob(12))))");
  if (!one("SELECT 1 FROM orders LIMIT 1")) {
    const c = await browser.newContext({ extraHTTPHeaders: { "x-forwarded-for": "198.51.103.99" } });
    const p = await c.newPage();
    await p.goto("/products/red-burn");
    await p.getByRole("button", { name: /ADD TO CART/ }).first().click();
    await p.getByRole("link", { name: "CHECKOUT" }).click();
    await p.locator("#name").fill("Shot Customer");
    await p.locator("#phone").fill("03 555 777");
    await chooseLocation(p, "Beirut", "Beirut");
    await p.locator("#street").fill("Beirut, Hamra, test building, floor 2");
    await p.getByRole("button", { name: "PLACE ORDER" }).click();
    await p.getByText(/Order placed/).waitFor({ timeout: 20_000 });
    await c.close();
  }
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, extraHTTPHeaders: { "x-forwarded-for": "198.51.103.9" } });
  const page = await ctx.newPage();
  await page.goto("/");
  await scroll(page);
  await shot(page, "01-homepage");
  await page.goto("/products/red-burn");
  await scroll(page);
  await shot(page, "02-product-page");
  await page.getByRole("button", { name: /ADD TO CART/ }).first().evaluate((e: HTMLElement) => e.click());
  await page.getByRole("link", { name: "CHECKOUT" }).evaluate((e: HTMLElement) => e.click());
  await page.waitForURL(/\/checkout/);
  await shot(page, "03-checkout");
  await ctx.close();

  const a = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const admin = await a.newPage();
  await admin.goto("/admin/login");
  await admin.locator("input[name=email]").fill(USERS.owner.email);
  await admin.locator("input[name=password]").fill(E2E_PASSWORD);
  await admin.getByRole("button", { name: "Sign in" }).click();
  await admin.waitForURL(/\/admin(\?.*)?$/);
  const order = one<{ id: string }>("SELECT id FROM orders ORDER BY created_at DESC LIMIT 1")?.id;
  const product = one<{ id: string }>("SELECT id FROM products LIMIT 1")?.id;
  const pages: [string, string][] = [
    ["04-admin-dashboard", "/admin"],
    ["05-admin-orders-list", "/admin/orders"],
    ["06-admin-order-detail", `/admin/orders/${order}`],
    ["07-admin-product-editor", `/admin/products/${product}`],
    ["08-admin-affiliates", "/admin/affiliates"],
    ["09-admin-hero-slideshow-editor", "/admin/storefront/hero"],
  ];
  for (const [name, url] of pages) {
    await admin.goto(url);
    await scroll(admin);
    await shot(admin, name);
  }
  await a.close();
});
