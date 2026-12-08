"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { copy } from "@/config/copy";
import { ipFromHeaders } from "@/lib/client-ip";
import { getEngine } from "@/lib/db";
import { ensureTrackingToken } from "@/lib/order-link";
import { parseOrderRef } from "@/lib/order-ref";
import { normalizeLebanesePhone } from "@/lib/phone";
import { rateCount, rateHit, rateLimit } from "@/lib/rate-limit";

export type LookupState = { error?: string; order?: string; phone?: string } | null;

/**
 * /track: the customer enters the order number and the phone number used on the order. A match goes to the tracking page; anything else gets ONE generic
 * answer (never "wrong phone" or "no such order"). Every try is rate limited per IP, and after 5 failures in 15 minutes the IP (and the order number) is
 * locked out for the rest of that window, so the phone number cannot be guessed.
 */
export async function lookupTracking(_prev: LookupState, fd: FormData): Promise<LookupState> {
  const t = copy().order.page.track;
  const ip = ipFromHeaders(await headers());
  const WINDOW = 15 * 60_000;
  const number = parseOrderRef(String(fd.get("order") ?? "").slice(0, 20));
  const phone = normalizeLebanesePhone(String(fd.get("phone") ?? "").slice(0, 30));
  const typed = { order: String(fd.get("order") ?? "").slice(0, 20), phone: String(fd.get("phone") ?? "").slice(0, 30) }; // given back so a failed try does not clear the form
  const orderKey = `track-fail:order:${number ?? "none"}`;
  if (rateCount(`track-fail:ip:${ip}`) >= 5 || rateCount(orderKey) >= 5 || !rateLimit(`track-try:${ip}`, 20, 10 * 60_000)) return { error: t.locked, ...typed };

  let token: string | null = null;
  if (number !== null && phone) {
    const row = getEngine()
      .sqlite.prepare("SELECT o.id, c.phone FROM orders o JOIN customers c ON c.id = o.customer_id WHERE o.order_number = ? AND o.status != 'draft'")
      .get(number) as { id: string; phone: string } | undefined;
    if (row && row.phone === phone) token = ensureTrackingToken(row.id);
  }
  if (!token) {
    rateHit(`track-fail:ip:${ip}`, WINDOW);
    if (number !== null) rateHit(orderKey, WINDOW);
    return { error: t.notFound, ...typed };
  }
  redirect(`/t/${token}`);
}
