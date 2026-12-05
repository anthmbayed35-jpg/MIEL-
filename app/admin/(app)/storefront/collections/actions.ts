"use server";

import { revalidatePath } from "next/cache";
import { orFail } from "@/lib/version";
import { saveVersioned } from "@/lib/versioned";
import { audit } from "@/lib/audit";
import { requirePerm } from "@/lib/auth";
import { sanitizeCollections, validateCollections } from "@/config/collections";
import type { ActionState } from "@/components/admin/ActionForm";

/**
 * Saves all collections (THE LINEUP and any others) as one record, `pages_content` key `collections`: title, URL handle, supporting line, SEO title and
 * description, and the products with their order and shown/hidden flag. Stale-save protected, audited, and the storefront is revalidated so the change is
 * live at once. The Lineup collection cannot be removed; handles are unique and may only use lowercase letters, numbers and dashes.
 */
export async function saveCollections(_p: ActionState, fd: FormData): Promise<ActionState> {
  return orFail(() => saveImpl(fd));
}

async function saveImpl(fd: FormData): Promise<ActionState> {
  const admin = await requirePerm("content.manage");
  let raw: unknown;
  try {
    raw = JSON.parse(String(fd.get("payload") ?? ""));
  } catch {
    return { error: "Nothing to save." };
  }
  const rawCount = Array.isArray((raw as { collections?: unknown })?.collections) ? (raw as { collections: unknown[] }).collections.length : 0;
  const list = sanitizeCollections(raw);
  const errors = validateCollections(list, rawCount);
  if (errors.length) return { error: errors.join(" ") };
  saveVersioned("pages_content", "collections", { collections: list }, fd);
  await audit(admin, "collections_update", "content", "collections", {
    collections: list.map((c) => ({ handle: c.handle, shown: c.items.filter((i) => i.visible).length, hidden: c.items.filter((i) => !i.visible).length })),
  });
  revalidatePath("/", "layout");
  revalidatePath("/admin/storefront/collections");
  return { ok: "Collections saved. They are live on the store." };
}
