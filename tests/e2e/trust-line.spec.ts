import fs from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { BASE_URL, COPY_OFF_URL, E2E_PASSWORD, USERS } from "../support/e2e-env";

/**
 * "100% real honey": the old standalone claim "Real honey" never appears in the rendered HTML of the home page, the collection page or a product page
 * (both copy modes), and the trust line under ADD TO CART shows the three phrases on every product page at 360, 390 and 1440 without overflow or console
 * errors. The admin can edit the three phrases (live preview, saved, shown on the product pages, reset).
 * SHOTS_DIR=name saves screenshots of the buy box on each product page to .scratch/<name>.
 */
test.describe.configure({ mode: "default" });
test.setTimeout(120_000);

const SLUGS = ["red-burn", "gold", "creatine"];
const PHRASES = ["100% real honey", "Halal certified", "Cash on delivery"];
const OLD = /(?<!100% )real honey/i; // the phrase on its own, without the 100% in front of it
const PATHS = ["/", "/collections/the-lineup", ...SLUGS.map((s) => `/products/${s}`)];

for (const [mode, base] of [["claims on", BASE_URL], ["claims off", COPY_OFF_URL]] as const) {
  test(`no standalone "Real honey" in the rendered pages (${mode})`, async ({ request }) => {
    for (const p of PATHS) {
      const r = await request.get(`${base}${p}`);
      expect(r.status(), p).toBe(200);
      const html = await r.text();
      const hit = html.match(new RegExp(`.{0,60}${OLD.source}.{0,40}`, "i"));
      expect(hit?.[0] ?? null, `${p}: "Real honey" without 100%`).toBeNull();
    }
    const home = await (await request.get(`${base}/`)).text();
    expect(home).toMatch(/100% (real honey|REAL HONEY)/i);
  });
}

for (const w of [360, 390, 1440]) {
  test(`the trust line at ${w}px on every product page: three phrases, one centred line, no boxes, no overflow`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: w, height: w === 1440 ? 900 : 844 } });
    const page = await ctx.newPage();
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    for (const slug of SLUGS) {
      await page.goto(`/products/${slug}`, { waitUntil: "load" });
      const items = page.locator("ul.trust-line > li");
      await expect(items).toHaveText(PHRASES);
      const info = await items.evaluateAll((els) =>
        (els as HTMLElement[]).map((e) => {
          const c = getComputedStyle(e.querySelector("span:last-child")!);
          const r = e.getBoundingClientRect();
          const line = e.parentElement!.getBoundingClientRect();
          return { t: e.innerText, fs: parseFloat(c.fontSize), fw: Number(c.fontWeight), tt: c.textTransform, ff: c.fontFamily, color: c.color, ws: getComputedStyle(e).whiteSpace, left: r.left, right: r.right, top: r.top, h: r.height, lineLeft: line.left, lineRight: line.right, bg: getComputedStyle(e).backgroundColor, border: getComputedStyle(e).borderTopWidth };
        }),
      );
      for (const i of info) {
        expect(i.tt, i.t).toBe("none");
        expect(i.fs, i.t).toBeGreaterThanOrEqual(14);
        expect(i.fs, i.t).toBeLessThanOrEqual(15);
        expect(i.fw, i.t).toBeGreaterThanOrEqual(500);
        expect(i.ff, i.t).not.toMatch(/mono/i);
        expect(i.color, i.t).toBe("rgb(207, 203, 194)"); // #CFCBC2
        expect(i.ws, `${i.t} is one unit`).toBe("nowrap");
        expect(i.bg, `${i.t}: no background`).toBe("rgba(0, 0, 0, 0)");
        expect(i.border, `${i.t}: no border`).toBe("0px");
        expect(i.left).toBeGreaterThanOrEqual(0);
        expect(i.right).toBeLessThanOrEqual(w);
      }
      // wide: one line; at 360-390 it wraps at a separator (phrases 1 and 2, then 3), never inside a phrase
      const rows = new Set(info.map((i) => Math.round(i.top)));
      expect(rows.size, `${slug} at ${w}px`).toBe(w >= 1000 ? 1 : 2);
      // the dots are separate acid elements
      const dots = await page.locator("ul.trust-line .trust-dot").evaluateAll((els) => els.map((e) => ({ bg: getComputedStyle(e).backgroundColor, shown: getComputedStyle(e).display !== "none" })));
      expect(dots).toHaveLength(2);
      expect(dots.every((d) => d.bg === "rgb(218, 252, 105)")).toBe(true);
      expect(dots.filter((d) => d.shown).length).toBe(w >= 1000 ? 2 : 1);
      // 14px under the ADD TO CART button, centred in the buy box
      const gap = await page.evaluate(() => {
        const btn = [...document.querySelectorAll("button, a")].find((b) => /ADD TO CART/.test((b as HTMLElement).innerText) && b.getBoundingClientRect().height > 40)!;
        const ul = document.querySelector("ul.trust-line")!;
        return Math.round(ul.getBoundingClientRect().top - btn.getBoundingClientRect().bottom);
      });
      expect(gap, "gap under the button").toBeGreaterThanOrEqual(12);
      expect(gap).toBeLessThanOrEqual(24);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
      const dir = process.env.SHOTS_DIR;
      if (dir) {
        fs.mkdirSync(`.scratch/${dir}`, { recursive: true });
        const box = await page.locator('div[data-pswap="buy"]').boundingBox();
        await page.screenshot({ path: `.scratch/${dir}/${slug}-${w}.png`, clip: { x: 0, y: Math.max(0, box!.y - 8), width: w, height: Math.min(box!.height + 16, 900) }, fullPage: true });
      }
    }
    expect(errors).toEqual([]);
    await ctx.close();
  });
}

async function signIn(page: Page) {
  await page.goto("/admin/login");
  await page.locator("input[name=email]").fill(USERS.owner.email);
  await page.locator("input[name=password]").fill(E2E_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/admin(\?.*)?$/);
}

test("admin: edit the trust line with a live preview, see it on the product pages, then reset", async ({ page, request }) => {
  await signIn(page);
  await page.setViewportSize({ width: 1280, height: 1000 });
  await page.goto("/admin/settings");
  const card = page.locator("section, div").filter({ has: page.getByText("Product page: trust line") }).last();
  await expect(page.getByTestId("trust-preview").locator("ul.trust-line > li")).toHaveText(PHRASES);
  await page.locator("input[name=trust3]").fill("Pay on delivery");
  await expect(page.getByTestId("trust-preview").locator("ul.trust-line > li").nth(2)).toHaveText("Pay on delivery"); // live preview
  await page.locator("input[name=trust1]").fill("100% REAL HONEY");
  await page.getByRole("button", { name: "Save trust line" }).click();
  await expect(page.getByText(/sentence case/)).toBeVisible(); // capitals are refused
  await page.locator("input[name=trust1]").fill("100% real honey");
  await page.getByRole("button", { name: "Save trust line" }).click();
  await expect(page.getByText("Trust line saved.")).toBeVisible();
  void card;
  for (const slug of SLUGS) {
    const html = await (await request.get(`/products/${slug}`)).text();
    expect(html).toContain("Pay on delivery");
  }
  await page.reload();
  await page.getByRole("checkbox", { name: /default wording/ }).check();
  await page.getByRole("button", { name: "Save trust line" }).click();
  await expect(page.getByText("Trust line reset")).toBeVisible();
  expect(await (await request.get("/products/gold")).text()).not.toContain("Pay on delivery");
});
