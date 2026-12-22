import { expect, test, type Browser, type Page } from "@playwright/test";
import { E2E_PASSWORD, USERS } from "../support/e2e-env";

/**
 * The motion layer: content is there without JavaScript, nothing moves under prefers-reduced-motion, the layout does not shift (CLS <= 0.02 at
 * 390px), ADD TO CART works while things are moving, and the admin switch (Full / Subtle / Off) is applied site-wide.
 */
test.describe.configure({ mode: "default" });
test.setTimeout(120_000);

const PATHS = ["/", "/products/gold", "/collections/the-lineup"];

const phone = (browser: Browser, opts: { js?: boolean; reduced?: boolean } = {}) =>
  browser.newContext({ viewport: { width: 390, height: 844 }, javaScriptEnabled: opts.js ?? true, reducedMotion: opts.reduced ? "reduce" : "no-preference" });

async function scrollThrough(page: Page) {
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y <= height; y += 500) {
    await page.evaluate((top) => window.scrollTo({ top, behavior: "instant" }), y);
    await page.waitForTimeout(90);
  }
}

test("without JavaScript every section is visible and the pictures are not covered", async ({ browser }) => {
  const ctx = await phone(browser, { js: false });
  const page = await ctx.newPage();
  for (const path of PATHS) {
    await page.goto(path);
    const hidden = await page.evaluate(() =>
      [...document.querySelectorAll("main h1, main h2, main h3, main p, main li, main table, main .btn, .reveal")]
        .filter((e) => {
          if (e.closest("[inert], details:not([open]), [aria-hidden='true'], .sr-only, .hidden, .sm\\:hidden")) return false;
          for (let n: Element | null = e; n; n = n.parentElement) if (Number(getComputedStyle(n).opacity) < 1 && !n.classList.contains("opacity-60")) return true;
          return false;
        })
        .map((e) => e.textContent?.slice(0, 40)),
    );
    expect(hidden, path).toEqual([]);
    await expect(page.locator("html")).not.toHaveAttribute("data-anim", /.*/);
    for (const cover of await page.locator("[data-img-loading]").all()) await expect(cover, path).toBeHidden();
  }
  await ctx.close();
});

test("prefers-reduced-motion: no animation runs and nothing is hidden", async ({ browser }) => {
  const ctx = await phone(browser, { reduced: true });
  const page = await ctx.newPage();
  for (const path of PATHS) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    await scrollThrough(page);
    await page.waitForTimeout(400);
    const state = await page.evaluate(() => ({
      running: document.getAnimations().filter((a) => a.playState === "running").map((a) => (a as CSSAnimation).animationName ?? (a as CSSTransition).transitionProperty),
      armed: document.querySelectorAll("[data-rv]").length,
      faded: [...document.querySelectorAll(".reveal")].filter((e) => getComputedStyle(e).opacity !== "1").length,
    }));
    expect(state, path).toEqual({ running: [], armed: 0, faded: 0 });
  }
  await page.goto("/");
  await page.getByRole("button", { name: "ADD TO CART, GOLD" }).click();
  await expect(page.locator("[data-fly]")).toHaveCount(0);
  await expect(page.getByRole("dialog", { name: "Your cart" })).toBeVisible();
  await ctx.close();
});

for (const path of ["/", "/products/gold"]) {
  test(`CLS stays under 0.02 at 390px while scrolling: ${path}`, async ({ browser }) => {
    const ctx = await phone(browser);
    const page = await ctx.newPage();
    await page.addInitScript(() => {
      const w = window as unknown as { __cls: number };
      w.__cls = 0;
      new PerformanceObserver((list) => {
        for (const e of list.getEntries() as unknown as { value: number; hadRecentInput: boolean }[]) if (!e.hadRecentInput) w.__cls += e.value;
      }).observe({ type: "layout-shift", buffered: true });
    });
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    await scrollThrough(page);
    await page.waitForTimeout(1200);
    expect(await page.evaluate(() => (window as unknown as { __cls: number }).__cls)).toBeLessThan(0.02);
    await ctx.close();
  });
}

test("full animations: sections reveal once, and ADD TO CART works while things move", async ({ browser }) => {
  const ctx = await phone(browser);
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-anim", "full");
  await page.waitForLoadState("networkidle");
  await expect(page.locator("#faq [data-rv='armed']").first()).toBeAttached(); // far below the screen: waiting
  await page.locator("#faq h2").scrollIntoViewIfNeeded();
  await expect(page.locator("#faq h2")).toBeVisible();
  await expect(page.locator("#faq [data-rv='in']").first()).toBeAttached();

  const add = page.getByRole("button", { name: "ADD TO CART, GOLD" });
  // two taps in a row, the second while the first carton is still flying (no waiting for any animation)
  await add.evaluate((b: HTMLElement) => { b.click(); b.click(); });
  await expect(add).toContainText("ADDED");
  const drawer = page.getByRole("dialog", { name: "Your cart" });
  await expect(drawer).toBeVisible();
  await expect(drawer.getByRole("heading", { name: "Cart (2)" })).toBeVisible();
  await expect(page.locator("[data-fly]")).toHaveCount(0); // the flying carton cleans up
  await drawer.getByRole("button", { name: "Close cart" }).click();
  await expect(page.getByRole("button", { name: "Open cart, 2 items" })).toBeVisible();
  await expect(add).not.toContainText("ADDED");

  // a soft page change still navigates
  await page.getByRole("link", { name: "GOLD product page" }).click();
  await expect(page).toHaveURL(/\/products\/gold$/);
  await page.getByRole("button", { name: /^ADD TO CART · / }).click();
  await expect(drawer.getByRole("heading", { name: "Cart (3)" })).toBeVisible();
  expect(errors).toEqual([]);
  await ctx.close();
});

async function saveLevel(page: Page, level: "full" | "subtle" | "off") {
  await page.goto("/admin/settings");
  await page.locator("select[name=level]").selectOption(level);
  await page.getByRole("button", { name: "Save animations" }).click();
  await expect(page.getByText("Animations saved.")).toBeVisible();
}

test("admin: Animations Full / Subtle / Off applies to the whole storefront at once", async ({ page, browser }) => {
  await page.goto("/admin/login");
  await page.locator("input[name=email]").fill(USERS.owner.email);
  await page.locator("input[name=password]").fill(E2E_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/admin(\?.*)?$/);
  const ctx = await phone(browser);
  const shop = await ctx.newPage();
  try {
    await saveLevel(page, "off");
    await shop.goto("/");
    await expect(shop.locator("html")).toHaveAttribute("data-anim", "off");
    await shop.waitForLoadState("networkidle");
    await scrollThrough(shop);
    const state = await shop.evaluate(() => ({ running: document.getAnimations().filter((a) => a.playState === "running").length, armed: document.querySelectorAll("[data-rv]").length }));
    expect(state).toEqual({ running: 0, armed: 0 });
    await saveLevel(page, "subtle");
    await shop.goto("/products/gold");
    await expect(shop.locator("html")).toHaveAttribute("data-anim", "subtle");
  } finally {
    await saveLevel(page, "full");
    await ctx.close();
  }
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-anim", "full");
});
