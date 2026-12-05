import fs from "node:fs";
import path from "node:path";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { E2E_PASSWORD, MAINT_URL, ROOT, USERS } from "../support/e2e-env";
import { exec, one } from "../support/e2e-db";
import { chooseLocation } from "../support/location";
import { adminPages, orderToken, productSlugs } from "../support/pages-inventory";
import { auditPage, installProbes, settle, withErrorWatch, type Finding } from "../support/mobile-audit";

/**
 * THE MOBILE SUITE (npm run test:mobile). Every storefront page and state, and every admin page and state, audited at phone and tablet
 * widths for overflow, input and text sizes, tap targets, fixed bars, images, console and network errors, layout shift and axe-core
 * (WCAG A/AA incl. contrast). Default widths 360, 390 and 768; MOBILE_FULL=1 adds 375x667, 412x915 and 1440x900 (the one-off full audit).
 * The findings are written to test-results/mobile-audit.json; the last test fails when there is even one.
 */
test.describe.configure({ mode: "default" });
test.setTimeout(600_000);

const SIZES = [
  { name: "360x640", width: 360, height: 640 },
  { name: "390x844", width: 390, height: 844 },
  { name: "768x1024", width: 768, height: 1024 },
  ...(process.env.MOBILE_FULL ? [{ name: "375x667", width: 375, height: 667 }, { name: "412x915", width: 412, height: 915 }, { name: "1440x900", width: 1440, height: 900 }] : []),
];

const findings: Finding[] = [];
const skipped: string[] = [];
const visited: string[] = [];
let ip = 10;

async function context(browser: Browser, w: number, h: number) {
  const name = browser.browserType().name();
  return browser.newContext({
    viewport: { width: w, height: h },
    hasTouch: w < 800,
    isMobile: w < 500 && name !== "firefox",
    deviceScaleFactor: w < 500 ? 2 : 1,
    extraHTTPHeaders: { "x-forwarded-for": `198.51.102.${ip++}` },
  });
}

async function audit(page: Page, vp: string, url: string, state: string, opts: { axe?: boolean } = {}) {
  visited.push(`${vp} ${url} [${state}]`);
  // layout shift is a page-load metric (a state change after a click is a response to the user); /admin/print is a paper document
  const got = await auditPage(page, { page: url, viewport: vp, state }, { ...opts, cls: state === "default", fonts: !url.startsWith("/admin/print") });
  findings.push(...got);
}

/** Opens `url`, settles it and audits it (plus console and network errors while it loaded). */
async function visit(page: Page, vp: string, url: string, state = "default", expected = 200) {
  const { result, errors } = await withErrorWatch(page, async () => {
    const res = await page.goto(url, { waitUntil: "load" });
    await settle(page);
    return res?.status() ?? 0;
  });
  for (const e of errors) if (!(expected === 404 && e.kind === "http")) findings.push({ page: url, viewport: vp, state, kind: e.kind, detail: e.detail });
  if (result !== expected) findings.push({ page: url, viewport: vp, state, kind: "status", detail: `HTTP ${result}, expected ${expected}` });
  await audit(page, vp, url, state);
}

/** Runs a state action (open a menu, submit an empty form), audits, and records when the control does not exist. */
async function stateOf(page: Page, vp: string, url: string, state: string, act: () => Promise<void>, after?: () => Promise<void>) {
  const { errors } = await withErrorWatch(page, async () => {
    try {
      await act();
      await page.waitForTimeout(450);
    } catch (e) {
      skipped.push(`${vp} ${url} [${state}]: ${(e as Error).message.split("\n")[0].slice(0, 100)}`);
      return;
    }
    await audit(page, vp, url, state);
  });
  for (const e of errors) findings.push({ page: url, viewport: vp, state, kind: e.kind, detail: e.detail });
  try {
    await after?.();
  } catch {}
}

const click = (page: Page, loc: ReturnType<Page["locator"]>) => loc.first().evaluate((e: HTMLElement) => e.click()); // a DOM click: a sticky header never intercepts it

test("setup: an order and an ambassador, so the order, customer, tracking and ambassador pages have something to show", async ({ browser }) => {
  if (!one("SELECT 1 FROM affiliates LIMIT 1"))
    exec("INSERT INTO affiliates (id, name, instagram_handle, code, tier, private_token) VALUES (lower(hex(randomblob(16))), 'Mobile Tester', 'mobile.tester', 'MOBILEAUD', 'seed', 'mobiletoken_' || lower(hex(randomblob(12))))");
  if (one("SELECT 1 FROM orders LIMIT 1")) return;
  const ctx = await browser.newContext({ extraHTTPHeaders: { "x-forwarded-for": "198.51.102.250" } });
  const page = await ctx.newPage();
  await page.goto("/products/red-burn");
  await page.getByRole("button", { name: /ADD TO CART/ }).first().click();
  await page.getByRole("link", { name: "CHECKOUT" }).click();
  await page.locator("#name").fill("Mobile Customer");
  await page.locator("#phone").fill("03 555 321");
  await chooseLocation(page, "Beirut", "Beirut");
  await page.locator("#street").fill("Beirut, Hamra, test building, floor 2");
  await page.getByRole("button", { name: "PLACE ORDER" }).click();
  await expect(page.getByText(/Order placed/)).toBeVisible({ timeout: 20_000 });
  await ctx.close();
});

for (const vp of SIZES) {
  test(`storefront at ${vp.name}: every page and state`, async ({ browser }) => {
    const ctx = await context(browser, vp.width, vp.height);
    const page = await ctx.newPage();
    await installProbes(page);
    const slugs = productSlugs();

    // home, with the header menu open and the cart drawer open (empty)
    await visit(page, vp.name, "/");
    await stateOf(page, vp.name, "/", "menu open", () => click(page, page.getByRole("button", { name: "MENU" })), () => page.keyboard.press("Escape"));
    await stateOf(page, vp.name, "/", "empty cart drawer open", () => click(page, page.getByRole("button", { name: /Open cart/ })), () => click(page, page.getByRole("button", { name: "Close cart" })));
    await visit(page, vp.name, "/collections/the-lineup");
    await stateOf(page, vp.name, "/collections/the-lineup", "cart drawer after ADD TO CART", async () => {
      await click(page, page.locator("article[data-product] button.btn-dark"));
      await page.getByRole("link", { name: "CHECKOUT" }).waitFor();
    }, () => click(page, page.getByRole("button", { name: "Close cart" })));
    for (const slug of slugs) {
      await visit(page, vp.name, `/products/${slug}`);
    }
    // a product page scrolled so the sticky buy bar shows, then add to cart and open the drawer
    await page.goto(`/products/${slugs[0]}`);
    await stateOf(page, vp.name, `/products/${slugs[0]}`, "scrolled (sticky buy bar)", async () => {
      await page.evaluate(() => window.scrollTo(0, 1100));
    });
    await stateOf(page, vp.name, `/products/${slugs[0]}`, "cart drawer with an item", async () => {
      await click(page, page.getByRole("button", { name: /ADD TO CART/ }));
      await page.getByRole("link", { name: "CHECKOUT" }).waitFor();
    });
    // checkout: empty validation, long text, then the filled form
    await stateOf(page, vp.name, "/checkout", "form", async () => {
      await click(page, page.getByRole("link", { name: "CHECKOUT" }));
      await page.waitForURL(/\/checkout/);
      await settle(page);
    });
    await stateOf(page, vp.name, "/checkout", "validation errors", () => click(page, page.getByRole("button", { name: "PLACE ORDER" })));
    await stateOf(page, vp.name, "/checkout", "long names", async () => {
      await page.locator("#name").fill("Mohammad Abdelrahman Al-Hussein Al-Khoury Bin Ibrahim Al-Sayyed Al-Fakhoury");
      await page.locator("#street").fill("Beirut, Hamra, an extremely long street name with a building name and a floor number and a landmark near the old pharmacy, behind the bakery");
      await page.locator("#notes").fill("Please call before arriving. ".repeat(10)).catch(() => {});
    });
    await visit(page, vp.name, "/ambassadors");
    await stateOf(page, vp.name, "/ambassadors", "validation errors", () => click(page, page.getByRole("button", { name: /apply|submit|send/i })));
    await visit(page, vp.name, "/credits");
    await visit(page, vp.name, "/policies/shipping");
    await visit(page, vp.name, "/does-not-exist", "404", 404);
    const token = orderToken();
    if (token) await visit(page, vp.name, `/order/${token}`);
    await visit(page, vp.name, "/ambassador/login");
    await ctx.close();

    // the maintenance page (same build, SITE_MODE=maintenance)
    const m = await context(browser, vp.width, vp.height);
    const mp = await m.newPage();
    await installProbes(mp);
    const res = await mp.goto(MAINT_URL + "/", { waitUntil: "load" });
    expect(res?.status()).toBe(503);
    await audit(mp, vp.name, "/ (maintenance)", "maintenance");
    await m.close();
  });

  test(`admin at ${vp.name}: sign-in pages, every page and the mobile menus`, async ({ browser }) => {
    test.skip(browser.browserType().name() !== "chromium", "admin sign-in does not complete on WebKit over plain http in this setup; the admin is audited in Chromium (see docs/MOBILE-AUDIT.md)");
    const ctx = await context(browser, vp.width, vp.height);
    const page = await ctx.newPage();
    await installProbes(page);
    await visit(page, vp.name, "/admin/login", "signed out");
    await visit(page, vp.name, "/admin/forgot", "signed out");
    await visit(page, vp.name, "/admin/set-password?token=invalid", "invalid link");
    await page.goto("/admin/login");
    await page.locator("input[name=email]").fill(USERS.owner.email);
    await page.locator("input[name=password]").fill(E2E_PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL(/\/admin(\?.*)?$/);
    await settle(page);

    for (const url of adminPages()) await visit(page, vp.name, url);
    await visit(page, vp.name, "/admin/storefront/hero", "hero editor");
    if (vp.width >= 1024) {
      // the desktop menu keeps every label on one line (a word-wrap rule once broke "Dashboard" into two lines)
      const wrapped = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('nav[aria-label="Admin"] a')].filter((a) => a.getBoundingClientRect().height > 50).map((a) => a.textContent));
      if (wrapped.length) findings.push({ page: "/admin/storefront/hero", viewport: vp.name, state: "top menu", kind: "menu-wraps", detail: wrapped.join(", ") });
    }

    // menus and overlays that only exist on some widths
    await page.goto("/admin");
    await settle(page);
    if (vp.width < 1024) {
      await stateOf(page, vp.name, "/admin", "More sheet open", () => click(page, page.getByRole("button", { name: "More" })), () => click(page, page.getByRole("button", { name: /Close/ })));
    }
    await stateOf(page, vp.name, "/admin", "notifications open", () => click(page, page.getByRole("button", { name: /notification/i })), () => page.keyboard.press("Escape"));
    await stateOf(page, vp.name, "/admin", "search open", () => click(page, page.getByRole("button", { name: /search/i })), () => page.keyboard.press("Escape"));
    // forms with validation errors
    await page.goto("/admin/products/new");
    await stateOf(page, vp.name, "/admin/products/new", "validation errors", async () => {
      await page.evaluate(() => document.querySelector("form")?.setAttribute("novalidate", ""));
      await click(page, page.locator("form").getByRole("button", { name: /save|create|add/i }));
    });
    await page.goto("/admin/orders/new");
    await stateOf(page, vp.name, "/admin/orders/new", "validation errors", async () => {
      await page.evaluate(() => document.querySelector("form")?.setAttribute("novalidate", ""));
      await click(page, page.locator("form").getByRole("button", { name: /save|create|add|place/i }));
    });
    // long names (one customer renamed for the check, put back after)
    const cust = one<{ id: string; name: string }>("SELECT id, name FROM customers LIMIT 1");
    if (cust) {
      exec("UPDATE customers SET name = ? WHERE id = ?", "Mohammad Abdelrahman Al-Hussein Al-Khoury Bin Ibrahim Al-Sayyed Al-Fakhoury", cust.id);
      try {
        await visit(page, vp.name, "/admin/customers", "long name");
        await visit(page, vp.name, `/admin/customers/${cust.id}`, "long name");
      } finally {
        exec("UPDATE customers SET name = ? WHERE id = ?", cust.name, cust.id);
      }
    }
    await ctx.close();
  });
}

test("report: no overflow, no console or network errors, no tap or input size problems, no axe violations, CLS 0.05 or less", async () => {
  fs.mkdirSync(path.join(ROOT, "test-results"), { recursive: true });
  const unique = [...new Map(findings.map((f) => [`${f.viewport}|${f.page}|${f.state}|${f.kind}|${f.detail}`, f])).values()];
  fs.writeFileSync(path.join(ROOT, "test-results", "mobile-audit.json"), JSON.stringify({ visited, skipped, findings: unique }, null, 2));
  expect(visited.length).toBeGreaterThan(100);
  const lines = unique.slice(0, 40).map((f) => `${f.viewport} ${f.page} [${f.state}] ${f.kind}: ${f.detail}`);
  expect(unique.length, `${unique.length} findings, first ones:\n${lines.join("\n")}`).toBe(0);
});
