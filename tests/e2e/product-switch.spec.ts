import { expect, test, type Page } from "@playwright/test";

/**
 * Switching flavour on a product page is a client-side swap: the header, announcement strip and footer stay mounted (a window marker survives, so the
 * document was never reloaded), the URL, title and history follow, the page stays at the top, the focus stays on the flavour switcher, a polite live
 * region announces it, and nothing shifts (CLS <= 0.02). Also with prefers-reduced-motion.
 */
test.describe.configure({ mode: "default" });
test.setTimeout(90_000);

const nav = (page: Page) => page.locator("nav[aria-label='Choose flavour']");
const settle = (page: Page) => page.waitForTimeout(900);
async function startCls(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as { __cls: number };
    w.__cls = 0;
    new PerformanceObserver((l) => {
      for (const e of l.getEntries() as unknown as { hadRecentInput: boolean; value: number }[]) if (!e.hadRecentInput) w.__cls += e.value;
    }).observe({ type: "layout-shift", buffered: false });
  });
}

for (const vp of [{ width: 390, height: 844 }, { width: 1280, height: 800 }]) {
  test(`switching flavours at ${vp.width}px: no reload, URL, title, focus, scroll and layout shift`, async ({ page }) => {
    await page.setViewportSize(vp);
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    await page.goto("/products/red-burn");
    await expect(nav(page).locator("a[data-flavour='red-burn']")).toHaveAttribute("aria-current", "page");
    await page.evaluate(() => {
      (window as unknown as { __marker: string }).__marker = "alive";
    });
    await startCls(page);
    const header = await page.locator("header").first().elementHandle();
    const titleBefore = await page.title();

    await nav(page).locator("a[data-flavour='gold']").click();
    await expect(page).toHaveURL(/\/products\/gold$/);
    await expect(nav(page).locator("a[data-flavour='gold']")).toHaveAttribute("aria-current", "page");
    await expect(page.getByRole("heading", { level: 1 })).toContainText(/GOLD/i);
    await settle(page);
    expect(await page.evaluate(() => (window as unknown as { __marker?: string }).__marker)).toBe("alive");
    expect(await header!.evaluate((n) => n.isConnected)).toBe(true); // the header element itself was never remounted
    expect(await page.title()).not.toBe(titleBefore);
    expect(await page.title()).toMatch(/GOLD/i);
    expect(await page.evaluate(() => window.scrollY)).toBeLessThanOrEqual(2);
    expect(await page.evaluate(() => document.activeElement?.getAttribute("data-flavour"))).toBe("gold");
    await expect(page.locator("#pswap-live")).toContainText(/GOLD/i);
    await expect(page.locator("#pswap-live")).toHaveAttribute("aria-live", "polite");

    await nav(page).locator("a[data-flavour='creatine']").click();
    await expect(page).toHaveURL(/\/products\/creatine$/);
    await settle(page);

    await page.goBack();
    await expect(page).toHaveURL(/\/products\/gold$/);
    await expect(nav(page).locator("a[data-flavour='gold']")).toHaveAttribute("aria-current", "page");
    await page.goBack();
    await expect(page).toHaveURL(/\/products\/red-burn$/);
    await expect(nav(page).locator("a[data-flavour='red-burn']")).toHaveAttribute("aria-current", "page");
    await page.goForward();
    await expect(page).toHaveURL(/\/products\/gold$/);
    await settle(page);

    expect(await page.evaluate(() => (window as unknown as { __marker?: string }).__marker)).toBe("alive");
    const cls = await page.evaluate(() => (window as unknown as { __cls: number }).__cls);
    expect(cls, "layout shift during the swaps").toBeLessThanOrEqual(0.02);
    expect(errors).toEqual([]);
  });
}

test("with prefers-reduced-motion the swap is instant (a plain fade) and still works", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
  const page = await ctx.newPage();
  await page.goto("/products/red-burn");
  await page.evaluate(() => {
    (window as unknown as { __marker: string }).__marker = "alive";
  });
  await nav(page).locator("a[data-flavour='creatine']").click();
  await expect(page).toHaveURL(/\/products\/creatine$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(/CREATINE/i);
  expect(await page.evaluate(() => (window as unknown as { __marker?: string }).__marker)).toBe("alive");
  expect(await page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches)).toBe(true);
  await ctx.close();
});
