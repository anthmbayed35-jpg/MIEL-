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
