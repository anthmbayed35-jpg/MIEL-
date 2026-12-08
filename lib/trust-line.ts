import "server-only";
import { getEngine } from "./db";
import { copy } from "@/config/copy";

export const TRUST_MAX_LEN = 40;
export const TRUST_COUNT = 3;

/** The record the admin saves (Settings > Product page > Trust line): `{ trust: [three phrases] }`, or `{ trust: null }` for the default. */
export function getTrustSetting(): { items: string[] | null; version: number } {
  const row = getEngine().sqlite.prepare("SELECT value, version FROM settings WHERE key = 'product_page'").get() as { value: string; version: number } | undefined;
  let items: string[] | null = null;
  try {
    const v = row ? (JSON.parse(row.value) as { trust?: unknown }) : null;
    if (Array.isArray(v?.trust) && v!.trust.length === TRUST_COUNT && v!.trust.every((t) => typeof t === "string" && t.trim() && t.length <= TRUST_MAX_LEN)) items = (v!.trust as string[]).map((t) => t.trim());
  } catch {
    items = null; // an unreadable record falls back to the default
  }
  return { items, version: row?.version ?? 0 };
}

/** The three phrases shown under ADD TO CART on every product page: what the team saved, else the default wording. */
export const getTrustLine = (): string[] => getTrustSetting().items ?? copy().product.trust;
