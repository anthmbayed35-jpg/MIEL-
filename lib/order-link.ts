import "server-only";
import crypto from "node:crypto";
import { getEngine } from "./db";
import { absoluteUrl } from "./site-url";

/** The private link token of an order: 128 random bits as 32 lowercase hex characters (URL-safe). Never the order number. */
export const newOrderToken = () => crypto.randomBytes(16).toString("hex");
export const TOKEN_RE = /^[0-9a-f]{32}$/;

/** The customer page of an order. The domain comes only from lib/site-url.ts. */
export const customerOrderUrl = (token: string) => absoluteUrl(`/o/${token}`);

/** The order's token (a database trigger gives every order one; this repairs a missing one just in case). */
export function ensureOrderToken(orderId: string): string {
  const sqlite = getEngine().sqlite;
  const row = sqlite.prepare("SELECT public_token FROM orders WHERE id = ?").get(orderId) as { public_token: string | null } | undefined;
  if (row?.public_token && TOKEN_RE.test(row.public_token)) return row.public_token;
  const token = newOrderToken();
  sqlite.prepare("UPDATE orders SET public_token = ? WHERE id = ?").run(token, orderId);
  return token;
}

/** A new token: the old link and every QR code printed with it stop working at once. Returns the new token, or null if there is no such order. */
export function regenerateOrderToken(orderId: string): string | null {
  const sqlite = getEngine().sqlite;
  const token = newOrderToken();
  const r = sqlite.prepare("UPDATE orders SET public_token = ? WHERE id = ?").run(token, orderId);
  return r.changes ? token : null;
}

/** The tracking page of an order: /t/<tracking token>. A SEPARATE token from the QR code's (orders.tracking_token), so each link can be regenerated alone. */
export const trackingUrl = (token: string) => absoluteUrl(`/t/${token}`);

export function ensureTrackingToken(orderId: string): string {
  const sqlite = getEngine().sqlite;
  const row = sqlite.prepare("SELECT tracking_token FROM orders WHERE id = ?").get(orderId) as { tracking_token: string | null } | undefined;
  if (row?.tracking_token && TOKEN_RE.test(row.tracking_token)) return row.tracking_token;
  const token = newOrderToken();
  sqlite.prepare("UPDATE orders SET tracking_token = ? WHERE id = ?").run(token, orderId);
  return token;
}

/** A new tracking token: the old tracking link stops working. The QR code's token is not touched. */
export function regenerateTrackingToken(orderId: string): string | null {
  const token = newOrderToken();
  const r = getEngine().sqlite.prepare("UPDATE orders SET tracking_token = ? WHERE id = ?").run(token, orderId);
  return r.changes ? token : null;
}

/** One scan of the QR page (plain counters: a number and a time, nothing about the visitor). */
export function countQrScan(token: string) {
  getEngine().sqlite.prepare("UPDATE orders SET qr_scan_count = qr_scan_count + 1, qr_last_scanned_at = ? WHERE public_token = ?").run(new Date().toISOString(), token);
}

/** One tap on ORDER AGAIN on the QR page. Returns false when the token matches no order. */
export function countReorder(token: string): boolean {
  return getEngine().sqlite.prepare("UPDATE orders SET reorder_clicks = reorder_clicks + 1, reorder_last_at = ? WHERE public_token = ?").run(new Date().toISOString(), token).changes > 0;
}
