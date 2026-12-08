import fs from "node:fs";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { E2E_PASSWORD, MAINT_URL, USERS } from "../support/e2e-env";
import { exec, one, query } from "../support/e2e-db";

/**
 * The QR page (ORDER AGAIN), order tracking (/t/<token>, /track), the confirmation screen's TRACK YOUR ORDER button and the admin WhatsApp updates, on the
 * production build. SHOTS_DIR=name saves 390px screenshots to .scratch/<name>.
 */
test.describe.configure({ mode: "serial" });
test.setTimeout(120_000);

const order = () =>
  one<{ id: string; public_token: string; tracking_token: string; phone: string; order_number: number; status: string }>(
    "SELECT o.id, o.public_token, o.tracking_token, c.phone, o.order_number, o.status FROM orders o JOIN customers c ON c.id = o.customer_id WHERE o.is_test = 0 ORDER BY o.created_at DESC LIMIT 1",
  );
const items = (id: string) => query<{ product_id: string; name: string; qty: number }>("SELECT product_id, name, qty FROM order_items WHERE order_id = ?", id);
let ipn = 30;
const visitor = (browser: Browser, w = 390) => browser.newContext({ viewport: { width: w, height: 844 }, extraHTTPHeaders: { "x-forwarded-for": `198.51.100.${ipn++}` } });
const noOverflow = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
const shot = async (page: Page, name: string, full = true) => {
  const d = process.env.SHOTS_DIR;
  if (!d) return;
  fs.mkdirSync(`.scratch/${d}`, { recursive: true });
  await page.screenshot({ path: `.scratch/${d}/${name}.png`, fullPage: full });
};
async function signIn(page: Page) {
  await page.goto("/admin/login");
  await page.locator("input[name=email]").fill(USERS.owner.email);
  await page.locator("input[name=password]").fill(E2E_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/admin(\?.*)?$/);
}

test("the QR page: items, ORDER AGAIN, no tracker; the scan is counted; ORDER AGAIN adds the same items to the cart and opens the drawer", async ({ browser }) => {
  const o = order();
  test.skip(!o, "no order in the test database");
  exec("UPDATE orders SET status = 'delivered', delivered_at = ? WHERE id = ?", "2026-12-09T10:00:00.000Z", o!.id);
  const before = one<{ n: number; r: number }>("SELECT qr_scan_count n, reorder_clicks r FROM orders WHERE id = ?", o!.id)!;
  const ctx = await visitor(browser);
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto(`/o/${o!.public_token}`);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(`MP-${o!.order_number}`);
  await expect(page.getByTestId("status-line")).toHaveText("Delivered on 9 December");
  await expect(page.getByTestId("tracker")).toHaveCount(0);
  for (const i of items(o!.id)) await expect(page.locator("main")).toContainText(i.name);
  await expect(page.getByRole("link", { name: "Choose different flavours" })).toHaveAttribute("href", /\/collections\//);
  await expect(page.getByRole("link", { name: /WHATSAPP US ABOUT THIS ORDER/ })).toHaveAttribute("href", /^https:\/\/wa\.me\/\d+\?text=/);
  await noOverflow(page);
  await shot(page, "qr-390");
  expect(one<{ n: number }>("SELECT qr_scan_count n FROM orders WHERE id = ?", o!.id)!.n).toBe(before.n + 1);

  await page.getByTestId("reorder").click();
  await expect(page.getByRole("dialog", { name: "Your cart" })).toBeVisible();
  const cart = await page.evaluate(() => JSON.parse(localStorage.getItem("miel_cart_v1") ?? "{}") as Record<string, number>);
  for (const i of items(o!.id)) expect(cart[i.product_id], i.name).toBe(i.qty);
  await expect(page.getByTestId("reorder-msg")).toContainText("Added to your cart");
  const after = one<{ r: number }>("SELECT reorder_clicks r FROM orders WHERE id = ?", o!.id)!;
  expect(after.r).toBe(before.r + 1);
  expect(errors).toEqual([]);
  await ctx.close();
});

test("ORDER AGAIN with a sold-out item: the rest is added and the message names what could not be added", async ({ browser }) => {
  const o = order();
  test.skip(!o, "no order in the test database");
  const its = items(o!.id);
  const gone = its[0];
  const before = one<{ on_hand: number }>("SELECT on_hand FROM inventory_items WHERE product_id = ?", gone.product_id)!.on_hand;
  exec("UPDATE inventory_items SET on_hand = 0 WHERE product_id = ?", gone.product_id);
  try {
    const ctx = await visitor(browser);
    const page = await ctx.newPage();
    await page.goto(`/o/${o!.public_token}`);
    await page.getByTestId("reorder").click();
    const msg = page.getByTestId("reorder-msg");
    if (its.length > 1) {
      await expect(msg).toContainText(`We could not add: ${gone.name}`);
      const cart = await page.evaluate(() => JSON.parse(localStorage.getItem("miel_cart_v1") ?? "{}") as Record<string, number>);
      expect(cart[gone.product_id]).toBeUndefined();
      for (const i of its.slice(1)) expect(cart[i.product_id]).toBe(i.qty);
      await expect(page.getByRole("dialog", { name: "Your cart" })).toBeVisible();
    } else {
      await expect(msg).toContainText("Nothing from this order is available");
      await expect(page.getByRole("dialog", { name: "Your cart" })).toHaveCount(0);
    }
    await ctx.close();
  } finally {
    exec("UPDATE inventory_items SET on_hand = ? WHERE product_id = ?", before, gone.product_id);
  }
});

test("the tracking page: timeline with times, the amount to pay, no private data, a different token from the QR", async ({ browser }) => {
  const o = order();
  test.skip(!o, "no order in the test database");
  expect(o!.tracking_token).not.toBe(o!.public_token);
  exec("UPDATE orders SET status = 'out_for_delivery', delivered_at = NULL, address = ?, customer_notes = ? WHERE id = ?", "Secret Street 99 Bldg Z, Hayata", "SECRET NOTE ring twice", o!.id);
  exec("INSERT INTO order_events (id, order_id, type, message, to_status, actor) VALUES (lower(hex(randomblob(8))), ?, 'status', 'x', 'confirmed', 'e2e'), (lower(hex(randomblob(8))), ?, 'status', 'x', 'out_for_delivery', 'e2e')", o!.id, o!.id);
  const ctx = await visitor(browser);
  const page = await ctx.newPage();
  const res = await page.goto(`/t/${o!.tracking_token}`);
  expect(res?.status()).toBe(200);
  expect(res?.headers()["cache-control"]).toMatch(/no-store/);
  expect(res?.headers()["x-robots-tag"]).toMatch(/noindex/);
  const step = (k: string) => page.locator(`[data-step=${k}]`);
  await expect(step("placed")).toHaveAttribute("data-done", "true");
  await expect(step("confirmed")).toHaveAttribute("data-done", "true");
  await expect(step("out_for_delivery")).toHaveAttribute("data-current", "true");
  await expect(step("delivered")).toHaveAttribute("data-done", "false");
  await expect(step("confirmed")).toContainText(/\d{2}:\d{2}/); // the time of the step
  await expect(page.getByTestId("pay-line")).toContainText(/Pay \$[\d.]+ in cash/);
  const html = (await page.content()) + (await page.locator("body").innerText());
  for (const secret of ["Secret Street", "SECRET NOTE", o!.phone, o!.phone.replace(/\D/g, ""), o!.public_token, "google.com/maps"]) expect(html, secret).not.toContain(secret);
  await noOverflow(page);
  await shot(page, "tracking-390");
  await ctx.close();
  // the QR token does not open the tracking page and the tracking token does not open the QR page
  const r = await page.context().request;
  void r;
});

test("wrong tracking and QR tokens: one generic answer; the two tokens do not open each other's page", async ({ request }) => {
  const o = order();
  test.skip(!o, "no order in the test database");
  for (const url of [`/t/${"a".repeat(32)}`, `/t/${o!.public_token}`, `/o/${o!.tracking_token}`, "/t/abc"]) {
    const r = await request.get(url);
    expect(r.status(), url).toBe(404);
    expect(await r.text()).toContain("Order not found");
  }
});

test("/track: the right order number and phone open the tracking page; a wrong phone gets one generic message; repeated failures lock out", async ({ browser }) => {
  const o = order();
  test.skip(!o, "no order in the test database");
  const ctx = await visitor(browser);
  const page = await ctx.newPage();
  await page.goto("/track");
  await shot(page, "track-390");
  await noOverflow(page);
  await page.locator("input[name=order]").fill(`MP-${o!.order_number}`);
  await page.locator("input[name=phone]").fill("03 000 000");
  await page.getByRole("button", { name: "TRACK" }).click();
  await expect(page.getByTestId("track-error")).toContainText("We could not find that order");
  await page.locator("input[name=phone]").fill(o!.phone);
  await page.getByRole("button", { name: "TRACK" }).click();
  await page.waitForURL(new RegExp(`/t/${o!.tracking_token}$`));
  await expect(page.getByRole("heading", { level: 1 })).toContainText(`MP-${o!.order_number}`);
  await ctx.close();

  // lockout (an order number that does not exist, so no real order is locked): five misses, then a lockout message
  const ctx2 = await visitor(browser);
  const p2 = await ctx2.newPage();
  await p2.goto("/track");
  for (let i = 0; i < 5; i++) {
    await p2.locator("input[name=order]").fill("MP-9998");
    await p2.locator("input[name=phone]").fill(`03 11${i} 111`);
    await p2.getByRole("button", { name: "TRACK" }).click();
    await expect(p2.getByTestId("track-error")).toContainText("could not find");
  }
  await p2.locator("input[name=phone]").fill(o!.phone);
  await p2.locator("input[name=order]").fill(`MP-${o!.order_number}`);
  await p2.getByRole("button", { name: "TRACK" }).click();
  await expect(p2.getByTestId("track-error")).toContainText("Too many tries");
  await ctx2.close();
});

test("maintenance mode still serves the QR page, the tracking page and /track", async ({ request }) => {
  const o = order();
  test.skip(!o, "no order in the test database");
  expect((await request.get(`${MAINT_URL}/o/${o!.public_token}`)).status()).toBe(200);
  expect((await request.get(`${MAINT_URL}/t/${o!.tracking_token}`)).status()).toBe(200);
  const t = await request.get(`${MAINT_URL}/track`);
  expect(t.status()).toBe(200);
  expect(await t.text()).toContain("Track your order");
  expect((await request.get(`${MAINT_URL}/`)).status()).toBe(503);
  expect((await request.get(`${MAINT_URL}/t/${"b".repeat(32)}`)).status()).toBe(404);
});

test("the confirmation screen has TRACK YOUR ORDER, Copy link and Share on WhatsApp (wa.me with the link)", async ({ browser }) => {
  const o = order();
  test.skip(!o, "no order in the test database");
  const ctx = await visitor(browser);
  const page = await ctx.newPage();
  await page.goto(`/order/${o!.public_token}`);
  const track = page.getByTestId("track-order");
  await expect(track).toHaveText("TRACK YOUR ORDER");
  await expect(track).toHaveAttribute("href", `/t/${o!.tracking_token}`);
  const link = await page.getByTestId("copy-tracking-link").getAttribute("data-link");
  expect(link).toMatch(new RegExp(`/t/${o!.tracking_token}$`));
  const share = await page.getByTestId("share-tracking-link").getAttribute("href");
  expect(share).toMatch(/^https:\/\/wa\.me\/\?text=/);
  expect(decodeURIComponent(share!.split("?text=")[1])).toContain(link!);
  expect(share).not.toContain(o!.phone.replace(/\D/g, "")); // no phone number anywhere in the page's links
  await page.waitForTimeout(3600);
  await shot(page, "confirm-390");
  await track.click();
  await expect(page).toHaveURL(new RegExp(`/t/${o!.tracking_token}$`));
  await ctx.close();
});

test("admin: QR stats, tracking link, WhatsApp update (logged), regenerate tracking alone, orders list quick action, settings and dashboard", async ({ page, request }) => {
  const o = order();
  test.skip(!o, "no order in the test database");
  exec("UPDATE orders SET status = 'confirmed' WHERE id = ?", o!.id);
  await signIn(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/admin/orders/${o!.id}`);
  await expect(page.getByTestId("admin-qr").locator("svg")).toBeVisible();
  await expect(page.getByTestId("qr-stats")).toContainText(/QR scanned \d+ times?, last on .*reordered from this page \d+ times?/);
  await expect(page.getByTestId("copy-tracking-link")).toHaveAttribute("data-link", new RegExp(`/t/${o!.tracking_token}$`));
  const wa = page.getByTestId("wa-update").first();
  const href = await wa.getAttribute("href");
  expect(href).toMatch(new RegExp(`^https://wa\\.me/${o!.phone.replace(/\D/g, "")}\\?text=`));
  const text = decodeURIComponent(href!.split("?text=")[1]);
  expect(text).toContain(`MP-${o!.order_number}`);
  expect(text).toContain(`/t/${o!.tracking_token}`);
  expect(text).not.toContain(o!.public_token);
  await shot(page, "admin-order-390");
  // opening it is written in the order history (the new tab is a wa.me page: block it, we only check the log)
  await page.context().route("https://wa.me/**", (r) => r.fulfill({ status: 200, body: "ok" }));
  const [popup] = await Promise.all([page.context().waitForEvent("page"), wa.click()]);
  await popup.close();
  await expect.poll(() => query("SELECT id FROM order_events WHERE order_id = ? AND message LIKE 'WhatsApp update opened%'", o!.id).length).toBeGreaterThan(0);

  // regenerate the tracking link: the old one dies, the QR link is untouched
  page.once("dialog", (d) => void d.accept());
  await page.getByRole("button", { name: "Regenerate tracking link" }).click();
  await expect(page.getByText(/New tracking link created/)).toBeVisible();
  const now = one<{ public_token: string; tracking_token: string }>("SELECT public_token, tracking_token FROM orders WHERE id = ?", o!.id)!;
  expect(now.tracking_token).not.toBe(o!.tracking_token);
  expect(now.public_token).toBe(o!.public_token);
  expect((await request.get(`/t/${o!.tracking_token}`)).status()).toBe(404);
  expect((await request.get(`/t/${now.tracking_token}`)).status()).toBe(200);
  expect((await request.get(`/o/${now.public_token}`)).status()).toBe(200);

  // the orders list: a WhatsApp update on the row; settings: templates and the disabled email row; dashboard: the reorder count
  await page.goto("/admin/orders");
  await expect(page.getByTestId("wa-update").first()).toHaveAttribute("href", /^https:\/\/wa\.me\/\d+\?text=/);
  await page.goto("/admin/settings");
  await expect(page.locator("textarea[name=confirmed]")).toContainText("{tracking_link}");
  await expect(page.getByTestId("email-updates-row")).toContainText("Email updates (needs mail setup)");
  await expect(page.getByTestId("email-updates-row")).toHaveAttribute("aria-disabled", "true");
  await page.goto("/admin");
  await expect(page.getByTestId("reorders-from-qr")).toContainText(/Reorders from QR: \d+/);
});

test("no courier link or courier tracking field was added to the admin order page", async ({ page }) => {
  const o = order();
  test.skip(!o, "no order in the test database");
  await signIn(page);
  await page.goto(`/admin/orders/${o!.id}`);
  const html = (await page.content()).toLowerCase();
  expect(html).not.toMatch(/track with courier|courier tracking|courier link/);
});

test("shots: the printed packing slip and invoice with the new QR label", async ({ page }) => {
  const o = order();
  test.skip(!process.env.SHOTS_DIR || !o, "SHOTS_DIR not set");
  exec("UPDATE orders SET address = ?, customer_notes = ? WHERE id = ?", "Main road · Hayata, Kesrwane, Mount Lebanon", "Please call first", o!.id);
  await signIn(page);
  await page.setViewportSize({ width: 794, height: 1123 });
  for (const type of ["packing", "invoice"]) {
    await page.goto(`/admin/print?ids=${o!.id}&type=${type}`);
    await page.emulateMedia({ media: "print" });
    await expect(page.locator(".print-area")).toContainText("SCAN TO ORDER AGAIN");
    await shot(page, `${type}-print`, false);
    await page.emulateMedia({ media: "screen" });
  }
});
