"use server";

import { headers } from "next/headers";
import { ipFromHeaders } from "@/lib/client-ip";
import { getEngine } from "@/lib/db";
import { countReorder, TOKEN_RE } from "@/lib/order-link";
import { rateLimit } from "@/lib/rate-limit";
import { inMaintenance } from "@/lib/site-mode";
import { previewAdmin } from "@/lib/preview";

export type ReorderResult = { ok: true; items: { productId: string; qty: number; name: string }[] } | { ok: false };

/**
 * ORDER AGAIN on the QR page: counts the tap on that order (a number, nothing about the visitor) and returns the product ids and quantities of the order. The
 * browser adds them to its own cart at TODAY's prices (the server prices every order again at checkout); nothing else is carried over, no coupon, no address.
 */
export async function reorderFromQr(token: string): Promise<ReorderResult> {
  if (typeof token !== "string" || !TOKEN_RE.test(token)) return { ok: false };
  if (inMaintenance() && !(await previewAdmin())) return { ok: false }; // orders are closed
  const ip = ipFromHeaders(await headers());
  if (!rateLimit(`reorder:${ip}`, 40, 10 * 60_000)) return { ok: false };
  const sqlite = getEngine().sqlite;
  const o = sqlite.prepare("SELECT id FROM orders WHERE public_token = ? AND status != 'draft'").get(token) as { id: string } | undefined;
  if (!o) return { ok: false };
  countReorder(token);
  const rows = sqlite.prepare("SELECT product_id, name, qty FROM order_items WHERE order_id = ?").all(o.id) as { product_id: string | null; name: string; qty: number }[];
  return { ok: true, items: rows.map((r) => ({ productId: r.product_id ?? "", qty: r.qty, name: r.name })) };
}
