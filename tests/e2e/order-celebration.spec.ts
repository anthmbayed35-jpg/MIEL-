import { expect, test, type Page } from "@playwright/test";
import { one } from "../support/e2e-db";

/**
 * The order-placed celebration on /order/<token>: it plays once per order (a flag in localStorage), a refresh shows the final state at once, the final
 * content is visible after about 3 seconds, prefers-reduced-motion gets a plain fade with no confetti canvas, and nothing logs a console error.
 */
test.describe.configure({ mode: "default" });
test.setTimeout(90_000);

const token = () => one<{ public_token: string }>("SELECT public_token FROM orders WHERE public_token IS NOT NULL AND is_test = 0 ORDER BY created_at DESC LIMIT 1")?.public_token;
const confetti = (page: Page) => page.locator("canvas[data-confetti]");

test("plays once: confetti and the sequence on the first view, none after a refresh", async ({ browser }) => {
  const t = token();
  test.skip(!t, "no order in the test database");
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto(`/order/${t}`);
  await expect(page.locator("html")).toHaveAttribute("data-cele", "play");
  await expect(confetti(page)).toHaveCount(1, { timeout: 4000 });
  await page.waitForTimeout(3800);
  // final state: everything visible, confetti gone, the number complete
  await expect(confetti(page)).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Order placed");
  await expect(page.locator("#cele-ref")).toHaveText(/MP-\d+/);
  for (const sel of [".cele-head", ".cele-card >> nth=0", ".cele-actions >> nth=1"]) {
    expect(await page.locator(sel).evaluate((e) => getComputedStyle(e).opacity), sel).toBe("1");
  }
  await expect(page.getByRole("link", { name: "CONTINUE SHOPPING" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);

  await page.reload();
  expect(await page.evaluate(() => document.documentElement.hasAttribute("data-cele"))).toBe(false);
  await page.waitForTimeout(800);
  await expect(confetti(page)).toHaveCount(0);
  await expect(page.locator(".cele-actions").last()).toBeVisible();
  expect(errors).toEqual([]);
  await ctx.close();
});

test("reduced motion: a plain fade, no confetti, final content at once", async ({ browser }) => {
  const t = token();
  test.skip(!t, "no order in the test database");
  const ctx = await browser.newContext({ viewport: { width: 360, height: 740 }, reducedMotion: "reduce" });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto(`/order/${t}`);
  await expect(page.locator("html")).toHaveAttribute("data-cele", "fade");
  await page.waitForTimeout(1200);
  await expect(confetti(page)).toHaveCount(0);
  await expect(page.locator(".cele-actions").last()).toBeVisible();
  expect(await page.locator(".cele-head").evaluate((e) => getComputedStyle(e).opacity)).toBe("1");
  expect(errors).toEqual([]);
  await ctx.close();
});
