import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", async () => (await import("../support/mocks")).navigationMock);
vi.mock("next/headers", async () => (await import("../support/mocks")).headersMock);
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { getEngine } from "../../lib/db/core";
import { placeOrder } from "@/app/actions/checkout";
import { reorderFromQr } from "@/app/actions/reorder";
import { lookupTracking } from "@/app/actions/track";
import { logWhatsappUpdate, regenerateCustomerLink, regenerateTrackingLink } from "@/app/admin/(app)/orders/actions";
import { saveWhatsappUpdates } from "@/app/admin/(app)/settings/actions";
import { countQrScan, TOKEN_RE } from "@/lib/order-link";
import { publicOrderByToken } from "@/lib/order-public";
import { setOrderStatus } from "@/lib/orders";
import { fillTemplate, getUpdateTemplates, updateKeyFor, whatsappUpdateHref } from "@/lib/whatsapp-updates";
import { CartProvider } from "@/components/CartProvider";
import { h, ID, reqHeaders, resetState } from "../support/state";
import { seedStore } from "../support/seed";
import { checkoutInput } from "../support/checkout";

let S: Awaited<ReturnType<typeof seedStore>>;
const sql = () => getEngine().sqlite;
let ip = 1;
beforeEach(async () => {
  resetState();
  S = await seedStore();
  h.user = null;
  reqHeaders["x-forwarded-for"] = `10.8.8.${ip++}`;
});
const place = (name = "Mira Khoury", phone = "03 555 859") => placeOrder(checkoutInput(S.red.id, { name, phone }));
const row = () => sql().prepare("SELECT id, order_number, public_token, tracking_token FROM orders ORDER BY order_number DESC LIMIT 1").get() as { id: string; order_number: number; public_token: string; tracking_token: string };
const fd = (o: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.set(k, v);
  return f;
};
const render = async (path: "o" | "t", token: string) => {
  const { default: Page } = path === "o" ? await import("@/app/(store)/o/[token]/page") : await import("@/app/(store)/t/[token]/page");
  const el = await Page({ params: Promise.resolve({ token }) });
  return renderToStaticMarkup(createElement(CartProvider as never, { products: [] } as never, el));
};

describe("two separate tokens", () => {
  it("the tracking token is its own 128-bit value, different from the QR token and unique per order", async () => {
    await place();
    reqHeaders["x-forwarded-for"] = "10.8.9.9";
    await place("Beta Two", "03 222 222");
    const all = sql().prepare("SELECT public_token p, tracking_token t FROM orders").all() as { p: string; t: string }[];
    expect(all).toHaveLength(2);
    for (const r of all) {
      expect(r.p).toMatch(TOKEN_RE);
      expect(r.t).toMatch(TOKEN_RE);
      expect(r.p).not.toBe(r.t);
    }
    expect(new Set(all.flatMap((r) => [r.p, r.t])).size).toBe(4);
    expect(sql().prepare("SELECT name FROM sqlite_master WHERE type = 'trigger' AND name = 'orders_tracking_token_default'").get()).toBeTruthy();
  });

  it("each can be regenerated alone: the old one stops working, the other keeps working", async () => {
    await place();
    const o = row();
    h.user = { id: ID.owner, email: "owner@t.test" };
    expect(publicOrderByToken(o.tracking_token, "track")).not.toBeNull();
    expect(publicOrderByToken(o.tracking_token, "qr")).toBeNull(); // a tracking token never opens the QR page, and the other way round
    expect(publicOrderByToken(o.public_token, "track")).toBeNull();

    expect(await regenerateTrackingLink(null, fd({ id: o.id }))).toMatchObject({ ok: expect.any(String) });
    const a = row();
    expect(a.tracking_token).not.toBe(o.tracking_token);
    expect(a.public_token).toBe(o.public_token); // the QR is untouched
    expect(publicOrderByToken(o.tracking_token, "track")).toBeNull();
    expect(publicOrderByToken(a.tracking_token, "track")).not.toBeNull();
    expect(publicOrderByToken(o.public_token, "qr")).not.toBeNull();

    expect(await regenerateCustomerLink(null, fd({ id: o.id }))).toMatchObject({ ok: expect.any(String) });
    const b = row();
    expect(b.public_token).not.toBe(o.public_token);
    expect(b.tracking_token).toBe(a.tracking_token); // the tracking link is untouched
    expect(publicOrderByToken(o.public_token, "qr")).toBeNull();
    const audit = sql().prepare("SELECT action, details FROM audit_log WHERE action LIKE 'order_%link_regenerate'").all() as { action: string; details: string }[];
    expect(audit.map((x) => x.action).sort()).toEqual(["order_link_regenerate", "order_tracking_link_regenerate"]);
    expect(JSON.stringify(audit)).not.toContain(b.tracking_token);
  });
});

describe("the QR page (/o/<token>) after delivery", () => {
  it("shows the items and ORDER AGAIN, has no status tracker, counts scans (not the same visitor twice) and reorder taps, and leaks nothing private", async () => {
    await place("Mira Khoury", "03 555 859");
    const o = row();
    const html = await render("o", o.public_token);
    expect(html).toContain("MP-1001");
    expect(html).toContain("RED BURN");
    expect(html).toContain("12 sachets");
    expect(html).toContain('data-testid="reorder"');
    expect(html).toContain("Choose different flavours");
    expect(html).toContain('data-testid="status-line"');
    expect(html).not.toContain('data-testid="tracker"');
    for (const secret of ["Hamra", "03 555", "3555859", "+961 ** ***", "google.com/maps", o.tracking_token]) expect(html, secret).not.toContain(secret);

    // a scan is counted once per visitor per 10 minutes; a second visitor counts again
    expect(sql().prepare("SELECT qr_scan_count n FROM orders").get()).toEqual({ n: 1 });
    await render("o", o.public_token);
    expect(sql().prepare("SELECT qr_scan_count n FROM orders").get()).toEqual({ n: 1 });
    reqHeaders["x-forwarded-for"] = "10.8.77.1";
    await render("o", o.public_token);
    expect(sql().prepare("SELECT qr_scan_count n, qr_last_scanned_at t FROM orders").get()).toMatchObject({ n: 2, t: expect.any(String) });
    countQrScan(o.public_token);
    expect(sql().prepare("SELECT qr_scan_count n FROM orders").get()).toEqual({ n: 3 });

    const r = await reorderFromQr(o.public_token);
    expect(r).toEqual({ ok: true, items: [{ productId: S.red.id, qty: 1, name: "RED BURN" }] });
    await reorderFromQr(o.public_token);
    expect(sql().prepare("SELECT reorder_clicks n, reorder_last_at t FROM orders").get()).toMatchObject({ n: 2, t: expect.any(String) });
    expect(await reorderFromQr("a".repeat(32))).toEqual({ ok: false });
    expect(await reorderFromQr("../x")).toEqual({ ok: false });
  });

  it("a TEST order is labelled TEST ORDER and offers no reorder", async () => {
    await place();
    const o = row();
    sql().prepare("UPDATE orders SET is_test = 1 WHERE id = ?").run(o.id);
    const html = await render("o", o.public_token);
    expect(html).toContain("TEST ORDER");
    expect(html).not.toContain('data-testid="reorder"');
  });
});

describe("the tracking page (/t/<token>)", () => {
  const steps = (html: string) => Object.fromEntries([...html.matchAll(/data-step="(\w+)" data-done="(true|false)" data-current="(true|false)"/g)].map((m) => [m[1], { done: m[2] === "true", current: m[3] === "true" }]));

  it("shows the timeline for each status, with the amount to pay while it is still to come, and no private data", async () => {
    await place("Mira Khoury", "03 555 859");
    const o = row();
    let html = await render("t", o.tracking_token);
    expect(steps(html)).toMatchObject({ placed: { done: true, current: true }, confirmed: { done: false }, out_for_delivery: { done: false }, delivered: { done: false } });
    expect(html).toContain('data-testid="pay-line"');
    expect(html).toContain("$35");
    for (const secret of ["Hamra", "03 555", "3555859", "google.com/maps", o.public_token]) expect(html, secret).not.toContain(secret);

    await setOrderStatus(o.id, "confirmed", "t");
    html = await render("t", o.tracking_token);
    expect(steps(html)).toMatchObject({ placed: { done: true, current: false }, confirmed: { done: true, current: true }, delivered: { done: false } });
    await setOrderStatus(o.id, "packed", "t");
    await setOrderStatus(o.id, "out_for_delivery", "t");
    html = await render("t", o.tracking_token);
    expect(steps(html)).toMatchObject({ confirmed: { done: true }, out_for_delivery: { done: true, current: true }, delivered: { done: false } });
    await setOrderStatus(o.id, "delivered", "t");
    html = await render("t", o.tracking_token);
    expect(steps(html)).toMatchObject({ out_for_delivery: { done: true, current: false }, delivered: { done: true, current: true } });
    expect(html).not.toContain('data-testid="pay-line"');
  });

  it("shows Cancelled (and Returned) as the end of the timeline", async () => {
    await place();
    const o = row();
    await setOrderStatus(o.id, "confirmed", "t");
    await setOrderStatus(o.id, "cancelled", "t", { reason: "customer asked" });
    const html = await render("t", o.tracking_token);
    expect(html).toContain('data-step="ended"');
    expect(html).toContain("Cancelled");
    expect(html).not.toContain('data-testid="pay-line"');
    expect(steps(html)).toMatchObject({ placed: { done: true }, confirmed: { done: true }, delivered: { done: false } });
  });

  it("a wrong token gets not-found, and the QR token does not open it", async () => {
    await place();
    const o = row();
    await expect(render("t", "a".repeat(32))).rejects.toThrow();
    await expect(render("t", o.public_token)).rejects.toThrow();
  });
});

describe("the /track lookup", () => {
  it("a matching order number and phone go to the tracking page (any phone format); anything else gets one generic message", async () => {
    await place("Mira Khoury", "03 555 859");
    const o = row();
    for (const phone of ["03 555 859", "+961 3 555 859", "009613555859"]) {
      reqHeaders["x-forwarded-for"] = `10.8.50.${Math.floor(Math.random() * 200) + 1}`;
      await expect(lookupTracking(null, fd({ order: "MP-1001", phone }))).rejects.toThrow(`NEXT_REDIRECT:/t/${o.tracking_token}`);
    }
    reqHeaders["x-forwarded-for"] = "10.8.51.1";
    const wrongPhone = await lookupTracking(null, fd({ order: "MP-1001", phone: "03 111 111" }));
    const wrongOrder = await lookupTracking(null, fd({ order: "MP-9999", phone: "03 555 859" }));
    const junk = await lookupTracking(null, fd({ order: "hello", phone: "x" }));
    expect(wrongPhone?.error).toMatch(/could not find that order/i);
    expect(wrongOrder?.error).toBe(wrongPhone?.error);
    expect(junk?.error).toBe(wrongPhone?.error);
  });

  it("locks out after repeated failures, even with the right phone afterwards", async () => {
    await place("Mira Khoury", "03 555 859");
    reqHeaders["x-forwarded-for"] = "10.8.60.1";
    for (let i = 0; i < 5; i++) expect((await lookupTracking(null, fd({ order: "MP-1001", phone: `03 11${i} 111` })))?.error).toMatch(/could not find/i);
    const locked = await lookupTracking(null, fd({ order: "MP-1001", phone: "03 555 859" }));
    expect(locked?.error).toMatch(/too many/i);
    reqHeaders["x-forwarded-for"] = "10.8.60.2"; // another visitor, but the order number itself is locked too
    expect((await lookupTracking(null, fd({ order: "MP-1001", phone: "03 555 859" })))?.error).toMatch(/too many/i);
  });
});

describe("WhatsApp updates from the admin", () => {
  it("builds a well-formed wa.me link per status with the first name, order number and tracking link; nothing for cancelled", async () => {
    await place("Mira Khoury", "03 555 859");
    const o = row();
    const cust = { name: "Mira Khoury", phone: "+9613555859" };
    for (const [status, word] of [["new", "confirmed"], ["confirmed", "confirmed"], ["out_for_delivery", "out for delivery"], ["delivered", "delivered"]] as const) {
      const href = whatsappUpdateHref({ id: o.id, order_number: o.order_number, status }, cust)!;
      expect(href, status).toMatch(/^https:\/\/wa\.me\/9613555859\?text=[^\s]+$/);
      const text = decodeURIComponent(href.split("?text=")[1]);
      expect(text).toContain("Hi Mira");
      expect(text).toContain("MP-1001");
      expect(text).toContain(word);
      expect(text).toContain(`/t/${o.tracking_token}`);
      expect(text).not.toContain(o.public_token);
      expect(text).not.toMatch(/\{\w+\}/);
    }
    expect(updateKeyFor("cancelled")).toBeNull();
    expect(whatsappUpdateHref({ id: o.id, order_number: o.order_number, status: "cancelled" }, cust)).toBeNull();
    expect(whatsappUpdateHref({ id: o.id, order_number: o.order_number, status: "confirmed" }, { name: "X", phone: "" })).toBeNull();
  });

  it("templates are editable (known placeholders only), and opening an update is written in the order history", async () => {
    await place();
    const o = row();
    h.user = { id: ID.owner, email: "owner@t.test" };
    expect(await saveWhatsappUpdates(null, fd({ version: "0", confirmed: "Hi {first_name}, {order_number} {nope}", out_for_delivery: "", delivered: "" }))).toMatchObject({ error: expect.stringMatching(/unknown placeholder \{nope\}/) });
    expect(await saveWhatsappUpdates(null, fd({ version: "0", confirmed: "Yo {first_name}! {order_number}: {tracking_link}", out_for_delivery: "", delivered: "" }))).toMatchObject({ ok: expect.any(String) });
    expect(getUpdateTemplates().templates.confirmed).toBe("Yo {first_name}! {order_number}: {tracking_link}");
    expect(getUpdateTemplates().templates.delivered).toMatch(/delivered/); // default for the blank one
    expect(fillTemplate("{first_name}|{order_number}|{tracking_link}", { first_name: "A", order_number: "B", tracking_link: "C" })).toBe("A|B|C");
    await logWhatsappUpdate(o.id);
    const ev = sql().prepare("SELECT message FROM order_events WHERE message LIKE 'WhatsApp update opened%'").all() as { message: string }[];
    expect(ev).toHaveLength(1);
    expect(ev[0].message).toMatch(/\(new\)/);
  });
});
