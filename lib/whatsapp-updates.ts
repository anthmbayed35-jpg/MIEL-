import "server-only";
import { getEngine } from "./db";
import { copy } from "@/config/copy";
import { orderRef } from "./order-ref";
import { ensureTrackingToken, trackingUrl } from "./order-link";
import { waLink } from "./phone";

/** The three templates the team can edit (Admin > Settings > WhatsApp updates). Placeholders: {first_name}, {order_number}, {tracking_link}. */
export const UPDATE_KEYS = ["confirmed", "out_for_delivery", "delivered"] as const;
export type UpdateKey = (typeof UPDATE_KEYS)[number];
export const PLACEHOLDERS = ["{first_name}", "{order_number}", "{tracking_link}"] as const;
export const UPDATE_MAX_LEN = 500;

export const UPDATE_LABEL: Record<UpdateKey, string> = { confirmed: "Confirmed", out_for_delivery: "Out for delivery", delivered: "Delivered" };

/** Which template an order status uses; null = no update message for that status (cancelled, refused, returned). */
export function updateKeyFor(status: string): UpdateKey | null {
  if (["draft", "new", "confirmed", "packed"].includes(status)) return "confirmed";
  if (status === "out_for_delivery") return "out_for_delivery";
  if (status === "delivered") return "delivered";
  return null;
}

export function getUpdateTemplates(): { templates: Record<UpdateKey, string>; custom: boolean; version: number } {
  const defaults = copy().whatsappUpdates;
  const row = getEngine().sqlite.prepare("SELECT value, version FROM settings WHERE key = 'whatsapp_updates'").get() as { value: string; version: number } | undefined;
  let saved: Partial<Record<UpdateKey, unknown>> = {};
  try {
    saved = row ? JSON.parse(row.value) : {};
  } catch {
    saved = {};
  }
  const templates = { ...defaults };
  let custom = false;
  for (const k of UPDATE_KEYS) {
    const v = saved[k];
    if (typeof v === "string" && v.trim()) {
      templates[k] = v;
      custom = true;
    }
  }
  return { templates, custom, version: row?.version ?? 0 };
}

export const fillTemplate = (tpl: string, v: { first_name: string; order_number: string; tracking_link: string }) =>
  tpl.replaceAll("{first_name}", v.first_name).replaceAll("{order_number}", v.order_number).replaceAll("{tracking_link}", v.tracking_link);

/**
 * The wa.me link the admin taps to send the customer an update for the order's CURRENT status: the customer's number in international format and the
 * message (first name, order number, tracking link) already written. Nothing is sent by the system; null when the status has no template or no phone.
 */
export function whatsappUpdateHref(o: { id: string; order_number: number | string; status: string }, customer: { name?: string | null; phone?: string | null } | null | undefined): string | null {
  const key = updateKeyFor(o.status);
  const phone = String(customer?.phone ?? "").replace(/\D/g, "");
  if (!key || !phone) return null;
  const { templates } = getUpdateTemplates();
  const text = fillTemplate(templates[key], {
    first_name: String(customer?.name ?? "").trim().split(/\s+/)[0] || "there",
    order_number: orderRef(Number(o.order_number)),
    tracking_link: trackingUrl(ensureTrackingToken(o.id)),
  });
  return waLink(phone, text);
}
