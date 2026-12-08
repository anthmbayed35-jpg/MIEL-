import fs from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { E2E_PASSWORD, USERS } from "../support/e2e-env";
import { exec, one } from "../support/e2e-db";

/**
 * Invoice and packing slip: only the customer's name, phone and the address text; never a Google Maps URL (not in the HTML, not printed). The admin order
 * page keeps a normal "Open in Maps" button that is hidden in print. Long addresses, notes and emails wrap inside the page at A4, A5 and a phone.
 * SHOTS_DIR=name saves screenshots of the invoice and packing slip to .scratch/<name>.
 */
test.describe.configure({ mode: "default" });
test.setTimeout(90_000);

const LONG = "Main road · Hayata, Kesrwane, Mount Lebanon " + "VeryLongStreetNameWithoutAnySpacesAtAll".repeat(4) + " https://example.com/a/very/long/link/that/has/no/break/points/".repeat(2);

async function signIn(page: Page) {
  await page.goto("/admin/login");
  await page.locator("input[name=email]").fill(USERS.owner.email);
  await page.locator("input[name=password]").fill(E2E_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/admin(\?.*)?$/);
}
const latest = () => one<{ id: string }>("SELECT id FROM orders ORDER BY created_at DESC LIMIT 1")?.id;

test("the invoice, packing slip and every print view never contain a Google Maps URL, the order page keeps an Open in Maps button hidden in print", async ({ page }) => {
  const id = latest();
  test.skip(!id, "no order in the test database");
  await signIn(page);
  for (const type of ["invoice", "slip"]) {
    const res = await page.goto(`/admin/print?ids=${id}&type=${type}`);
    expect(res?.status()).toBe(200);
    const html = await page.content();
    expect(html, type).not.toMatch(/google\.com\/maps|maps\.google|goo\.gl\/maps|maps\/search/i);
    await expect(page.locator(".print-area")).not.toContainText(/https?:\/\//);
    await expect(page.locator(".print-area")).toContainText("Deliver to");
    await page.emulateMedia({ media: "print" });
    expect(await page.locator(".print-area").innerText()).not.toMatch(/maps/i);
    await page.emulateMedia({ media: "screen" });
  }
  await page.goto(`/admin/orders/${id}`);
  const btn = page.getByRole("link", { name: "Open in Maps" });
  await expect(btn).toBeVisible();
  await expect(btn).toHaveAttribute("target", "_blank");
  expect(await btn.getAttribute("href")).toContain("google.com/maps");
  await page.emulateMedia({ media: "print" });
  await expect(btn).toBeHidden(); // .no-print
  await page.emulateMedia({ media: "screen" });
});

test("long addresses, notes and emails wrap inside the page at A4, A5 and a phone", async ({ page }) => {
  const id = latest();
  test.skip(!id, "no order in the test database");
  exec("UPDATE orders SET address = ?, customer_notes = ? WHERE id = ?", LONG, "Note " + LONG, id);
  await signIn(page);
  for (const w of [794, 559, 390]) {
    await page.setViewportSize({ width: w, height: 1100 });
    for (const type of ["invoice", "slip"]) {
      await page.goto(`/admin/print?ids=${id}&type=${type}`);
      await page.emulateMedia({ media: "print" });
      const over = await page.evaluate(() => {
        const area = document.querySelector(".print-area")!.getBoundingClientRect();
        let worst = 0;
        document.querySelectorAll(".print-area *").forEach((e) => { worst = Math.max(worst, e.getBoundingClientRect().right - area.right); });
        return { worst, sw: document.documentElement.scrollWidth - innerWidth };
      });
      expect(over.worst, `${type} at ${w}px`).toBeLessThanOrEqual(1);
      expect(over.sw, `${type} page width at ${w}px`).toBeLessThanOrEqual(1);
    }
  }
});

test("shots: the invoice and the packing slip", async ({ page }) => {
  const dir = process.env.SHOTS_DIR;
  test.skip(!dir || !latest(), "SHOTS_DIR not set");
  fs.mkdirSync(`.scratch/${dir}`, { recursive: true });
  exec("UPDATE orders SET address = ?, customer_notes = ? WHERE id = ?", "Main road · Hayata", "Please call first", latest());
  await signIn(page);
  await page.setViewportSize({ width: 794, height: 1000 });
  for (const type of ["invoice", "slip"]) {
    await page.goto(`/admin/print?ids=${latest()}&type=${type}`);
    await page.emulateMedia({ media: "print" });
    await page.screenshot({ path: `.scratch/${dir}/${type}.png`, clip: { x: 0, y: 0, width: 794, height: 560 } });
  }
});
