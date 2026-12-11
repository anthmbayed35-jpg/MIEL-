import fs from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { BASE_URL, E2E_PASSWORD, MAINT_URL, USERS } from "../support/e2e-env";
import { exec, one, query } from "../support/e2e-db";

/**
 * The policy pages and /contact: public, in the sitemap, footer and menu, open in maintenance mode, editable in Admin > Policies (editor with live preview,
 * sanitizing, versions, reset, custom pages, Published switch), the Business details placeholders, the contact form and its Messages list.
 * SHOTS_DIR=name saves 390px screenshots to .scratch/<name>.
 */
test.describe.configure({ mode: "serial" });
test.setTimeout(120_000);

const SLUGS = ["shipping", "returns", "privacy", "terms", "cookies", "health-safety"];
const ALL = [...SLUGS.map((s) => `/policies/${s}`), "/contact"];
const pageId = (slug: string) => one<{ id: string }>("SELECT id FROM policy_pages WHERE slug = ?", slug)!.id;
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

test("every page loads with a title, 'Last updated' and a contact button; the index lists them all; no braces and no draft badge for customers", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  for (const url of ALL) {
    const res = await page.goto(url);
    expect(res?.status(), url).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByTestId("last-updated")).toContainText(/Last updated \d{1,2} \w+ \d{4}/);
    await expect(page.getByTestId("policy-cta")).toBeVisible();
    const text = await page.locator("main").innerText();
    expect(text, url).not.toMatch(/\{[a-z_]+\}/);
    expect(text, url).not.toMatch(/DRAFT/);
    expect(text, url).not.toMatch(/undefined|null/);
  }
  await page.goto("/policies");
  await expect(page.getByTestId("policy-index").getByRole("link")).toHaveCount(7);
  expect(errors).toEqual([]);
});

test("the long pages have a table of contents; Health & safety has the product facts and the disclaimer", async ({ page }) => {
  await page.goto("/policies/shipping");
  await expect(page.getByTestId("toc").getByRole("link").first()).toBeVisible();
  await page.goto("/policies/health-safety");
  const body = await page.getByTestId("policy-body").innerText();
  expect(body).toContain("150 mg of caffeine per sachet");
  expect(body).toContain("RED BURN is caffeine-free");
  expect(body).toContain("5 g of creatine per sachet");
  expect(body).toContain("not for infants under 12 months");
  expect(body).toMatch(/not intended to diagnose, treat, cure or prevent any disease/);
});

test("the sitemap lists the index and every published page; the footer and the mobile menu link to them", async ({ page, request }) => {
  const sm = await (await request.get("/sitemap.xml")).text();
  for (const u of ["/policies", ...ALL]) expect(sm, u).toContain(`${u}</loc>`);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const links = page.getByTestId("footer-policies").getByRole("link");
  await expect(links).toHaveCount(7);
  const hrefs = await links.evaluateAll((els) => els.map((e) => (e as HTMLAnchorElement).getAttribute("href")));
  for (const h of hrefs) expect((await request.get(h!)).status(), h!).toBe(200);
  for (const l of await links.all()) expect((await l.boundingBox())!.height).toBeGreaterThanOrEqual(47);
  // the side menu has the same links
  await page.getByRole("button", { name: /menu/i }).first().click();
  const menu = page.getByTestId("menu-policies");
  await expect(menu.getByRole("link")).toHaveCount(7);
  expect(await menu.getByRole("link").evaluateAll((els) => els.map((e) => e.getAttribute("href")))).toEqual(hrefs);
  await menu.getByRole("link", { name: "Shipping policy" }).click();
  await expect(page).toHaveURL(/\/policies\/shipping$/);
});

test("checkout shows the agreement line with the three links under the order button (no checkbox)", async ({ page }) => {
  await page.goto("/products/red-burn");
  await page.getByRole("button", { name: /ADD TO CART/ }).first().click();
  await page.goto("/checkout");
  const legal = page.getByTestId("checkout-legal");
  await expect(legal).toContainText("By placing your order you agree to the Terms, Shipping and Returns policies");
  await expect(legal.getByRole("link")).toHaveCount(3);
  expect(await legal.getByRole("link").evaluateAll((els) => els.map((e) => e.getAttribute("href")))).toEqual(["/policies/terms", "/policies/shipping", "/policies/returns"]);
  await expect(page.locator("form input[type=checkbox]").filter({ hasText: /agree/i })).toHaveCount(0);
});

test("placeholders hide their line while empty (no business details yet), and fill once the business details are saved", async ({ page }) => {
  await page.goto("/policies/shipping");
  let body = await page.getByTestId("policy-body").innerText();
  expect(body).toContain("Delivery costs $");
  expect(body).not.toContain("Estimated delivery time");
  expect(body).not.toContain("Areas we cover");

  await signIn(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/admin/policies");
  await expect(page.getByTestId("business-warning")).toContainText("Fill in your business details");
  await page.goto("/admin/settings");
  await expect(page.getByTestId("business-warning")).toBeVisible();
  const card = page.locator("#business");
  await card.scrollIntoViewIfNeeded();
  await shot(page, "business-card-390");
  const d = process.env.SHOTS_DIR;
  if (d) {
    fs.mkdirSync(`.scratch/${d}`, { recursive: true });
    await card.screenshot({ path: `.scratch/${d}/business-card-390.png` });
  }
  await card.locator("input[name=delivery_time]").fill("1 to 3 working days");
  await card.locator("textarea[name=delivery_areas]").fill("all of Lebanon");
  await card.locator("textarea[name=business_address]").fill("Main road, Hayata");
  await card.locator("input[name=delivery_attempts]").fill("2");
  await card.locator("input[name=return_window]").fill("48 hours");
  await card.locator("input[name=refund_method]").fill("cash");
  await card.locator("input[name=business_hours]").fill("Mon to Sat, 9:00 to 18:00");
  await card.locator("input[name=lbp_rate]").fill("1 USD = 89,500 LBP");
  await card.locator("input[name=contact_email]").fill("hello@example.com");
  await card.getByRole("button", { name: "Save business details" }).click();
  await expect(page.getByText(/Business details saved/)).toBeVisible();
  await page.goto("/policies/shipping");
  body = await page.getByTestId("policy-body").innerText();
  expect(body).toContain("Estimated delivery time: 1 to 3 working days.");
  expect(body).toContain("Areas we cover: all of Lebanon.");
  expect(body).toContain("We try up to 2 times.");
  expect(body).toContain("Lebanese pound rate: 1 USD = 89,500 LBP.");
  expect(body).not.toMatch(/\{[a-z_]+\}/);
  await page.goto("/policies/returns");
  expect(await page.getByTestId("policy-body").innerText()).toContain("within 48 hours of delivery");
  await page.goto("/contact");
  expect(await page.getByTestId("policy-body").innerText()).toContain("Opening hours: Mon to Sat, 9:00 to 18:00");
});

test("admin Policies on a phone: the list (last updated, Published switch, DRAFT badges) and the editor with a live preview", async ({ page }) => {
  await signIn(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/admin/policies");
  await expect(page.getByTestId("policy-list").locator("li")).toHaveCount(7);
  await expect(page.getByTestId("draft-badge")).toHaveCount(7);
  await expect(page.getByTestId("policy-list")).toContainText("Last updated");
  await noOverflow(page);
  await shot(page, "admin-policies-390");
  for (const b of await page.getByTestId("policy-list").getByRole("button").all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(47);

  await page.goto(`/admin/policies/${pageId("shipping")}`);
  await expect(page.getByTestId("placeholders").getByRole("button")).toHaveCount(14);
  await shot(page, "admin-editor-390");
  const ta = page.getByLabel("Page text");
  await ta.fill("## Test heading\nA line with **bold** and a [link](https://example.com).\n- one\n- two\n<script>alert(1)</script>\nDelivery: {delivery_time} and {contact_phone}");
  const prev = page.getByTestId("editor-preview");
  await expect(prev.locator("h2")).toHaveText("Test heading");
  await expect(prev.locator("strong")).toHaveText("bold");
  await expect(prev.locator("li")).toHaveCount(2);
  expect(await prev.innerHTML()).not.toContain("<script");
  await expect(prev).not.toContainText("{");
  await ta.fill("");
  await page.getByRole("button", { name: "Heading", exact: true }).click();
  await ta.pressSequentially("Typed");
  await expect(prev.locator("h2")).toHaveText("Typed");
  await page.getByRole("button", { name: "{contact_email}" }).click();
  await expect(ta).toHaveValue(/\{contact_email\}$/);
  await noOverflow(page);
});

test("save: the page text changes, scripts are removed, 'last updated' moves, versions are listed and can be restored; Mark as reviewed; Reset to default", async ({ page, request }) => {
  await signIn(page);
  await page.setViewportSize({ width: 1100, height: 1200 });
  const id = pageId("returns");
  exec("UPDATE policy_pages SET updated_at = '2020-01-01T00:00:00.000Z' WHERE id = ?", id);
  await page.goto(`/admin/policies/${id}`);
  const original = await page.getByLabel("Page text").inputValue();
  await page.getByLabel("Page text").fill(`## Our rule\nUNIQUE-TEXT-123 nothing else.<script>alert('x')</script><img src=x onerror=alert(2)>`);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText(/Saved\. The page shows today/)).toBeVisible();
  const html = await (await request.get("/policies/returns")).text();
  expect(html).toContain("UNIQUE-TEXT-123");
  expect(html).not.toContain("alert('x')");
  expect(html).not.toMatch(/onerror/i);
  const row = one<{ updated_at: string; body: string }>("SELECT updated_at, body FROM policy_pages WHERE id = ?", id)!;
  expect(row.updated_at > "2025-01-01").toBe(true);
  expect(row.body).not.toContain("script");
  expect(await page.locator("body").innerText()).not.toContain("Last updated 1 January 2020");

  // versions: restore the first one (the default draft)
  await page.reload();
  const versions = page.getByTestId("versions").locator("li");
  expect(await versions.count()).toBeGreaterThanOrEqual(2);
  page.once("dialog", (d) => void d.accept());
  await versions.last().getByRole("button", { name: "Restore" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Restored." })).toBeVisible();
  expect(one<{ body: string }>("SELECT body FROM policy_pages WHERE id = ?", id)!.body).toBe(original);

  // mark as reviewed removes the DRAFT badge for this page only
  await page.reload();
  await expect(page.getByTestId("draft-badge")).toBeVisible();
  await page.getByRole("button", { name: "Mark as reviewed" }).click();
  await expect(page.getByTestId("draft-badge")).toHaveCount(0); // the badge and its card go away at once
  await page.goto("/admin/policies");
  await expect(page.getByTestId("draft-badge")).toHaveCount(6);

  // reset to default
  await page.goto(`/admin/policies/${id}`);
  await page.getByLabel("Page text").fill("Something I wrote.");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText(/Saved\./)).toBeVisible();
  page.once("dialog", (d) => void d.accept());
  await page.getByRole("button", { name: "Reset to default" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Reset to the default text" })).toBeVisible();
  expect(one<{ body: string }>("SELECT body FROM policy_pages WHERE id = ?", id)!.body).toBe(original);
  expect(await (await request.get("/policies/returns")).text()).not.toContain("Something I wrote.");
});

test("a custom page: create, it appears in the footer and the sitemap; unpublish and it is a 404 and gone from both", async ({ page, request }) => {
  await signIn(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/admin/policies/new");
  await page.locator("input[name=title]").fill("Gift cards");
  await page.locator("input[name=slug]").fill("gift-cards");
  await page.locator("textarea[name=body]").fill("## Gift cards\nNot available yet.");
  await page.locator("input[name=published]").check();
  await page.getByRole("button", { name: "Create page" }).click();
  await page.waitForURL(/\/admin\/policies\/[0-9a-f-]{36}$/);
  expect((await request.get("/policies/gift-cards")).status()).toBe(200);
  expect(await (await request.get("/sitemap.xml")).text()).toContain("/policies/gift-cards</loc>");
  await page.goto("/");
  await expect(page.getByTestId("footer-policies").getByRole("link", { name: "Gift cards" })).toBeVisible();
  // a built-in address cannot be reused
  await page.goto("/admin/policies/new");
  await page.locator("input[name=title]").fill("Terms 2");
  await page.locator("input[name=slug]").fill("terms");
  await page.locator("textarea[name=body]").fill("x");
  await page.getByRole("button", { name: "Create page" }).click();
  await expect(page.getByText(/taken by a built-in page/)).toBeVisible();

  await page.goto("/admin/policies");
  const row = page.getByTestId("policy-list").locator("li").filter({ hasText: "Gift cards" });
  await row.getByRole("button", { name: "Published ✓" }).click();
  await expect(page.getByText("Hidden from the site.")).toBeVisible();
  expect((await request.get("/policies/gift-cards")).status()).toBe(404);
  expect(await (await request.get("/sitemap.xml")).text()).not.toContain("gift-cards");
  await page.goto("/");
  await expect(page.getByTestId("footer-policies").getByRole("link", { name: "Gift cards" })).toHaveCount(0);
});

test("the contact form saves a message for the admin (rate limited), which shows as unread and can be marked read", async ({ browser, page }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, extraHTTPHeaders: { "x-forwarded-for": "198.51.100.200" } });
  const p = await ctx.newPage();
  await p.goto("/contact");
  await expect(p.getByTestId("contact-form")).toBeVisible();
  await p.locator("input[name=name]").fill("Mira Khoury");
  await p.locator("input[name=phone]").fill("03 123 456");
  await p.locator("textarea[name=message]").fill("Do you deliver to Zahle on Sundays?");
  await p.getByRole("button", { name: "SEND MESSAGE" }).click();
  await expect(p.getByTestId("contact-ok")).toContainText("Thank you");
  await noOverflow(p);
  await shot(p, "contact-390");
  expect(query("SELECT * FROM contact_messages WHERE message LIKE 'Do you deliver to Zahle%'")).toHaveLength(1);
  await ctx.close();

  await signIn(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/admin/policies/messages");
  const msg = page.getByTestId("messages").locator("li").filter({ hasText: "Zahle" });
  await expect(msg.getByTestId("unread-badge")).toBeVisible();
  await msg.getByRole("button", { name: "Mark read" }).click();
  await expect(page.getByText("Updated.")).toBeVisible();
  await page.reload();
  await expect(page.getByTestId("messages").locator("li").filter({ hasText: "Zahle" }).getByTestId("unread-badge")).toHaveCount(0);
});

test("maintenance mode: the policy pages, /contact and the contact form still work while the storefront is hidden", async ({ request, browser }) => {
  for (const url of ["/policies", ...ALL]) {
    const r = await request.get(`${MAINT_URL}${url}`);
    expect(r.status(), url).toBe(200);
  }
  expect((await request.get(`${MAINT_URL}/`)).status()).toBe(503);
  expect((await request.get(`${MAINT_URL}/policies/does-not-exist`)).status()).toBe(404);
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, extraHTTPHeaders: { "x-forwarded-for": "198.51.100.201" } });
  const p = await ctx.newPage();
  await p.goto(`${MAINT_URL}/contact`);
  await p.locator("input[name=name]").fill("Maintenance Visitor");
  await p.locator("textarea[name=message]").fill("A message sent while the site is hidden.");
  await p.getByRole("button", { name: "SEND MESSAGE" }).click();
  await expect(p.getByTestId("contact-ok")).toBeVisible();
  expect(query("SELECT id FROM contact_messages WHERE name = 'Maintenance Visitor'")).toHaveLength(1);
  await ctx.close();
});

for (const w of [360, 390, 412, 768, 1440]) {
  test(`no horizontal scroll and no console errors on every policy page at ${w}px`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: w, height: w >= 1000 ? 900 : 844 } });
    const page = await ctx.newPage();
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    for (const url of ["/policies", ...ALL]) {
      await page.goto(url);
      await noOverflow(page);
      if (w <= 412 && url !== "/policies") {
        const fs17 = await page.locator(".policy-prose p").first().evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
        expect(fs17, url).toBeGreaterThanOrEqual(16);
      }
      if (w === 390 && url === "/policies") await shot(page, "policies-index-390");
      if (w === 390 && url === "/policies/shipping") await shot(page, "shipping-390");
    }
    expect(errors).toEqual([]);
    await ctx.close();
  });
}
