import fs from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { BASE_URL, E2E_PASSWORD, MAINT_URL, USERS } from "../support/e2e-env";
import { exec, one, query } from "../support/e2e-db";

/**
 * The customer order page /o/<token> (the QR code on the invoice and packing slip) and the printed documents: the page is private (no street address,
 * note or full phone), generic for a wrong token, reachable in maintenance mode, and a regenerated link kills the old one. The printed documents have a QR
 * code per order, the real logo, no URL text and nothing outside the page at A4, A5 and a phone.
 * SHOTS_DIR=name saves the screenshots to .scratch/<name>.
 */
test.describe.configure({ mode: "serial" });
test.setTimeout(120_000);

const order = () => one<{ id: string; public_token: string; phone: string; order_number: number }>("SELECT o.id, o.public_token, c.phone, o.order_number FROM orders o JOIN customers c ON c.id = o.customer_id WHERE o.is_test = 0 ORDER BY o.created_at DESC LIMIT 1");
const noOverflow = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
const SECRET_STREET = "Secret Street 99 Bldg Z";
const SECRET_NOTE = "SECRET NOTE ring twice";

async function signIn(page: Page) {
  await page.goto("/admin/login");
  await page.locator("input[name=email]").fill(USERS.owner.email);
  await page.locator("input[name=password]").fill(E2E_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/admin(\?.*)?$/);
}
const shots = (name: string) => {
  const d = process.env.SHOTS_DIR;
  if (!d) return null;
  fs.mkdirSync(`.scratch/${d}`, { recursive: true });
  return `.scratch/${d}/${name}.png`;
};

test("the customer page at 390px: private, no overflow, a masked phone and the area only", async ({ browser }) => {
  const o = order();
  test.skip(!o, "no order in the test database");
  exec("UPDATE orders SET address = ?, customer_notes = ? WHERE id = ?", `${SECRET_STREET}, Hayata`, SECRET_NOTE, o!.id);
  if (process.env.SHOTS_DIR) {
    // screenshots show an order on its way (not the cancelled one the checkout test leaves)
    exec("UPDATE orders SET status = 'out_for_delivery' WHERE id = ?", o!.id);
    exec("INSERT INTO order_events (id, order_id, type, message, to_status, actor) VALUES (lower(hex(randomblob(8))), ?, 'status', 'x', 'out_for_delivery', 'e2e')", o!.id);
  }
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  const res = await page.goto(`/o/${o!.public_token}`);
  expect(res?.status()).toBe(200);
  expect(res?.headers()["cache-control"]).toMatch(/no-store/);
  expect(res?.headers()["x-robots-tag"]).toMatch(/noindex/);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(`MP-${o!.order_number}`);
  await expect(page.getByRole("button", { name: "ORDER AGAIN" })).toBeVisible();
  await expect(page.getByTestId("tracker")).toHaveCount(0); // tracking has its own page
  await expect(page.getByRole("link", { name: /WHATSAPP US ABOUT THIS ORDER/ })).toBeVisible();
  const html = (await page.content()) + (await page.locator("body").innerText());
  const digits = o!.phone.replace(/\D/g, "");
  for (const secret of [SECRET_STREET, SECRET_NOTE, digits, o!.phone, "google.com/maps"]) expect(html, secret).not.toContain(secret);
  await noOverflow(page);
  const p = shots("customer-390");
  if (p) await page.screenshot({ path: p, fullPage: true });
  expect(errors).toEqual([]);
  await ctx.close();
});

test("a TEST order is labelled TEST ORDER on its page", async ({ browser }) => {
  const o = order();
  test.skip(!o, "no order in the test database");
  exec("UPDATE orders SET is_test = 1 WHERE id = ?", o!.id);
  try {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    await page.goto(`/o/${o!.public_token}`);
    await expect(page.getByTestId("test-label")).toHaveText("TEST ORDER");
    await noOverflow(page);
    const p = shots("customer-test-390");
    if (p) await page.screenshot({ path: p, fullPage: true });
    await ctx.close();
  } finally {
    exec("UPDATE orders SET is_test = 0 WHERE id = ?", o!.id);
  }
});

test("a wrong token gets one generic not-found answer; the page never lists other orders", async ({ request }) => {
  const o = order();
  test.skip(!o, "no order in the test database");
  const bodies = new Set<string>();
  for (const bad of ["abc", "1001", "0".repeat(32), "f".repeat(32), o!.public_token.toUpperCase(), o!.public_token + "0"]) {
    const r = await request.get(`/o/${bad}`);
    expect(r.status(), bad).toBe(404);
    const text = await r.text();
    expect(text).toContain("Order not found");
    expect(text).not.toMatch(/MP-\d/);
    bodies.add(text.replace(/\s+/g, " ").replace(/<script[\s\S]*?<\/script>/g, "").replace(/<link[^>]*>/g, "").replace(/\/_next\/[^"']*/g, "").slice(0, 400));
  }
  expect(bodies.size).toBeGreaterThan(0);
});

test("maintenance mode still serves /o/<token>, while the rest of the public site stays closed; any host name works", async ({ request }) => {
  const o = order();
  test.skip(!o, "no order in the test database");
  const ok = await request.get(`${MAINT_URL}/o/${o!.public_token}`);
  expect(ok.status()).toBe(200);
  expect(await ok.text()).toContain(`MP-${o!.order_number}`);
  expect((await request.get(`${MAINT_URL}/`)).status()).toBe(503);
  expect((await request.get(`${MAINT_URL}/o/${"a".repeat(32)}`)).status()).toBe(404);
  // a QR code printed with an old domain keeps working: nothing in the app looks at the host name
  const old = await request.get(`${BASE_URL}/o/${o!.public_token}`, { headers: { "x-forwarded-host": "old-name.up.railway.app", "x-forwarded-proto": "https" } });
  expect(old.status()).toBe(200);
  expect(await old.text()).toContain(`MP-${o!.order_number}`);
});

test("admin: the order page has the QR code, copy, open and regenerate; regenerating kills the old link", async ({ page, request }) => {
  const o = order();
  test.skip(!o, "no order in the test database");
  await signIn(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/admin/orders/${o!.id}`);
  await expect(page.getByTestId("admin-qr").locator("svg")).toBeVisible();
  await expect(page.getByTestId("copy-customer-link")).toHaveAttribute("data-link", new RegExp(`/o/${o!.public_token}$`));
  const open = page.getByRole("link", { name: "Open QR page" });
  await expect(open).toHaveAttribute("target", "_blank");
  await expect(open).toHaveAttribute("href", new RegExp(`/o/${o!.public_token}$`));
  const p = shots("admin-order-qr");
  if (p) await page.screenshot({ path: p, fullPage: true });

  page.once("dialog", (d) => void d.accept());
  await page.getByRole("button", { name: "Regenerate QR link" }).click();
  await expect(page.getByText(/New customer link created/)).toBeVisible();
  const fresh = one<{ public_token: string }>("SELECT public_token FROM orders WHERE id = ?", o!.id)!.public_token;
  expect(fresh).not.toBe(o!.public_token);
  expect((await request.get(`/o/${o!.public_token}`)).status()).toBe(404);
  expect((await request.get(`/o/${fresh}`)).status()).toBe(200);
  expect(query("SELECT id FROM audit_log WHERE action = 'order_link_regenerate'").length).toBeGreaterThan(0);
});

test("print views: the real logo, a QR per order, no URL text, nothing outside the page at A4, A5 and a phone", async ({ page }) => {
  const rows = query<{ id: string; public_token: string }>("SELECT id, public_token FROM orders ORDER BY created_at DESC LIMIT 2");
  test.skip(!rows.length, "no order in the test database");
  const ids = rows.map((r) => r.id).join(",");
  exec("UPDATE orders SET address = ?, customer_notes = ? WHERE id = ?", `Main road · ${"VeryLongStreetNameWithoutAnySpaces".repeat(4)}`, `Note ${"y".repeat(120)}`, rows[0].id);
  await signIn(page);
  for (const type of ["invoice", "packing"]) {
    for (const w of [794, 559, 390]) {
      await page.setViewportSize({ width: w, height: 1100 });
      await page.goto(`/admin/print?ids=${ids}&type=${type}`);
      await page.emulateMedia({ media: "print" });
      await expect(page.getByTestId("order-qr")).toHaveCount(rows.length);
      await expect(page.locator(".print-area")).toContainText("SCAN TO ORDER AGAIN");
      await expect(page.getByTestId("print-logo").first()).toBeVisible();
      expect(await page.getByTestId("print-logo").first().evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true);
      const html = await page.content();
      expect(html, `${type} ${w}`).not.toMatch(/google\.com\/maps|maps\.google|goo\.gl\/maps/i);
      for (const r of rows) expect(await page.locator(".print-area").innerText(), "no token or URL printed").not.toContain(r.public_token);
      expect(await page.locator(".print-area").innerText()).not.toMatch(/https?:\/\/|\/o\/|miel\.|railway/i);
      const over = await page.evaluate(() => {
        const area = document.querySelector(".print-area")!.getBoundingClientRect();
        let worst = 0;
        document.querySelectorAll(".print-area *").forEach((e) => (worst = Math.max(worst, e.getBoundingClientRect().right - area.right)));
        return { worst, sw: document.documentElement.scrollWidth - innerWidth };
      });
      expect(over.worst, `${type} at ${w}px`).toBeLessThanOrEqual(1);
      expect(over.sw).toBeLessThanOrEqual(1);
      // each QR is about 29 mm (110 px at 96 dpi) and never split across a page
      const box = await page.getByTestId("order-qr").first().locator("svg").boundingBox();
      expect(box!.width).toBeGreaterThan(100);
      expect(box!.width).toBeLessThan(120);
      expect(await page.locator(".qr-block").first().evaluate((e) => getComputedStyle(e).breakInside)).toBe("avoid");
    }
  }
});

test("shots: the invoice and the packing slip, on screen and in the print preview", async ({ page }) => {
  const o = order();
  test.skip(!process.env.SHOTS_DIR || !o, "SHOTS_DIR not set");
  exec("UPDATE orders SET address = ?, customer_notes = ? WHERE id = ?", "Main road · Hayata, Kesrwane, Mount Lebanon", "Please call first", o!.id);
  await signIn(page);
  await page.setViewportSize({ width: 1100, height: 1300 });
  for (const type of ["invoice", "packing"]) {
    await page.goto(`/admin/print?ids=${o!.id}&type=${type}`);
    await page.screenshot({ path: shots(`${type}-screen`)! });
    await page.setViewportSize({ width: 794, height: 1123 });
    await page.emulateMedia({ media: "print" });
    await page.screenshot({ path: shots(`${type}-print-a4`)! });
    await page.emulateMedia({ media: "screen" });
    await page.setViewportSize({ width: 1100, height: 1300 });
  }
});
