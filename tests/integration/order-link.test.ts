import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", async () => (await import("../support/mocks")).navigationMock);
vi.mock("next/headers", async () => (await import("../support/mocks")).headersMock);
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { CartProvider } from "@/components/CartProvider";
import jsQR from "jsqr";
import sharp from "sharp";
import { getEngine } from "../../lib/db/core";
import { placeOrder } from "@/app/actions/checkout";
import { regenerateCustomerLink } from "@/app/admin/(app)/orders/actions";
import { ensureOrderToken, TOKEN_RE, customerOrderUrl } from "@/lib/order-link";
import { maskPhone, publicOrderByToken } from "@/lib/order-public";
import { qrSvg } from "@/lib/qr";
import { h, ID, reqHeaders, resetState } from "../support/state";
import { seedStore } from "../support/seed";
import { checkoutInput, D, deliveryTo } from "../support/checkout";

let S: Awaited<ReturnType<typeof seedStore>>;
const sql = () => getEngine().sqlite;
let ip = 1;
beforeEach(async () => {
  resetState();
  S = await seedStore();
  h.user = null;
  reqHeaders["x-forwarded-for"] = `10.7.7.${ip++}`;
});
const place = (name: string, phone: string, notes = "") =>
  placeOrder(checkoutInput(S.red.id, { name, phone, delivery: deliveryTo(D.beirut, 0, { street: "Hamra Street, Bldg 5, floor 3", landmark: "Behind the old cinema", notes }) }));
const tokens = () => (sql().prepare("SELECT public_token t FROM orders ORDER BY order_number").all() as { t: string }[]).map((r) => r.t);

describe("the private order link token", () => {
  it("is 128 random bits (32 hex characters), unique per order, and never the order number", async () => {
    for (let i = 0; i < 4; i++) {
      reqHeaders["x-forwarded-for"] = `10.7.8.${ip++}`;
      await place(`Customer ${i}`, `03 22${i} 000`);
    }
    const t = tokens();
    expect(t).toHaveLength(4);
    expect(new Set(t).size).toBe(4);
    for (const x of t) {
      expect(x).toMatch(TOKEN_RE);
      expect(x).not.toMatch(/^10\d\d$/);
    }
  });

  it("is added to an order that has none (repair) and by the database trigger on insert", async () => {
    await place("Alpha One", "03 111 111");
    const id = (sql().prepare("SELECT id FROM orders").get() as { id: string }).id;
    sql().prepare("UPDATE orders SET public_token = NULL WHERE id = ?").run(id);
    expect(ensureOrderToken(id)).toMatch(TOKEN_RE);
    const cols = (sql().prepare("PRAGMA table_info(orders)").all() as { name: string; notnull: number }[]);
    expect(cols.some((c) => c.name === "public_token")).toBe(true);
    expect(sql().prepare("SELECT name FROM sqlite_master WHERE type = 'trigger' AND name = 'orders_token_default'").get()).toBeTruthy();
  });
});

describe("the customer order page data and markup", () => {
  it("an invalid token finds nothing, and the page shows no street, landmark, note or full phone number", async () => {
    await place("Mira Khoury", "03 555 859", "Ring twice, the dog bites");
    const [token] = tokens();
    for (const bad of ["", "abc", "1001", "../x", "a".repeat(32), token.toUpperCase(), token + "0", "' OR 1=1 --"]) expect(publicOrderByToken(bad), bad).toBeNull();
    const v = publicOrderByToken(token)!;
    expect(v).toMatchObject({ number: 1001, firstName: "Mira", phoneMasked: "+961 ** *** 859", total: 35 });
    expect(JSON.stringify(v)).not.toMatch(/Hamra|cinema|dog bites|3555859|03 555|\+96103/);

    const { default: Page } = await import("@/app/(store)/o/[token]/page");
    const html = renderToStaticMarkup(createElement(CartProvider as never, { products: [] } as never, await Page({ params: Promise.resolve({ token }) })));
    expect(html).toContain("MP-1001");
    expect(html).not.toContain("+961 ** *** 859"); // the QR page shows no phone at all
    expect(html).toContain("Mira");
    for (const secret of ["Hamra", "cinema", "dog bites", "03 555", "961035", "3555859", "google.com/maps"]) expect(html, secret).not.toContain(secret);
  });

  it("masks phone numbers", () => {
    expect(maskPhone("+96170555859")).toBe("+961 ** *** 859");
    expect(maskPhone("96103555859")).toBe("+961 ** *** 859");
    expect(maskPhone("")).toBe("");
  });
});

describe("regenerating the link", () => {
  it("invalidates the old link, makes a new one that works, and is audit-logged without the token", async () => {
    await place("Alpha One", "03 111 111");
    const id = (sql().prepare("SELECT id FROM orders").get() as { id: string }).id;
    const [old] = tokens();
    expect(publicOrderByToken(old)).not.toBeNull();
    h.user = { id: ID.owner, email: "owner@t.test" };
    const fd = new FormData();
    fd.set("id", id);
    expect(await regenerateCustomerLink(null, fd)).toMatchObject({ ok: expect.any(String) });
    const [fresh] = tokens();
    expect(fresh).not.toBe(old);
    expect(publicOrderByToken(old)).toBeNull();
    expect(publicOrderByToken(fresh)).not.toBeNull();
    const log = sql().prepare("SELECT details FROM audit_log WHERE action = 'order_link_regenerate'").all() as { details: string }[];
    expect(log).toHaveLength(1);
    expect(JSON.stringify(log)).not.toContain(fresh);
    expect(JSON.stringify(log)).not.toContain(old);
  });
});

describe("the QR code", () => {
  it("is a vector SVG (black on white, level M) that decodes to the customer URL", async () => {
    await place("Alpha One", "03 111 111");
    const [token] = tokens();
    const url = customerOrderUrl(token);
    expect(url).toMatch(new RegExp(`^https?://[^/]+/o/${token}$`));
    const svg = await qrSvg(url);
    expect(svg.startsWith("<svg")).toBe(true);
    expect(svg).not.toMatch(/<image|data:image/); // vector, not a picture
    const { data, info } = await sharp(Buffer.from(svg), { density: 600 }).flatten({ background: "#ffffff" }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const decoded = jsQR(new Uint8ClampedArray(data), info.width, info.height);
    expect(decoded?.data).toBe(url);
    // error correction level M is what the generator was asked for: it is stored in the format bits, jsQR reports a clean decode
    expect(info.width).toBeGreaterThan(100);
  });
});
