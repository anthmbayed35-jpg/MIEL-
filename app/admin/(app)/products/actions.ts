"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { audit } from "@/lib/audit";
import { requirePerm } from "@/lib/auth";
import { getDb, must, type Row } from "@/lib/db";
import type { ActionState } from "@/components/admin/ActionForm";
import { orFail } from "@/lib/version";
import { cleanCard, cleanItems, removeUnused, saveImages } from "@/lib/product-images";

const refresh = (id?: string) => {
  revalidatePath("/", "layout"); // storefront (home, product pages, sitemap) picks up the change
  revalidatePath("/admin/products");
  if (id) revalidatePath(`/admin/products/${id}`);
};
const fail = (e: unknown): ActionState => ({ error: e instanceof Error ? e.message : "Something went wrong." });

/** "Label | value" lines -> [{a, b}]. Blank value stays blank (rendered as TBC for nutrition facts). */
function lines(text: string, sep: string) {
  return text.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => {
    const i = l.indexOf(sep);
    return i === -1 ? { a: l, b: "" } : { a: l.slice(0, i).trim(), b: l.slice(i + 1).trim() };
  });
}
const nullable = (v: FormDataEntryValue | null) => {
  const s = String(v ?? "").trim();
  return s && s.toUpperCase() !== "TBC" ? s : null;
};
const num = (v: FormDataEntryValue | null) => (String(v ?? "").trim() === "" ? null : Number(v));

export async function saveProduct(_p: ActionState, fd: FormData): Promise<ActionState> {
  const admin = await requirePerm("products.write");
  const db = getDb();
  const id = String(fd.get("id") ?? "");
  const name = String(fd.get("name") ?? "").trim();
  const slug = String(fd.get("slug") ?? "").trim().toLowerCase();
  if (!name) return { error: "Give the product a name." };
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) return { error: "Slug can only use lowercase letters, numbers and dashes (e.g. red-burn)." };
  const price = Number(fd.get("price"));
  if (!Number.isFinite(price) || price < 0) return { error: "Enter a valid price." };
  const kind = fd.get("kind") === "bundle" ? "bundle" : "single";
  const bundle = kind === "bundle"
    ? [...fd.entries()].filter(([k, v]) => k.startsWith("bundle_") && Number(v) > 0).map(([k, v]) => ({ product_id: k.slice(7), qty: Math.floor(Number(v)) }))
    : null;
  if (kind === "bundle" && !bundle?.length) return { error: "A bundle needs at least one product in it." };

  const row = {
    slug, name, kind, descriptor: String(fd.get("descriptor") ?? "").trim(), flavor: String(fd.get("flavor") ?? "").trim(),
    description: String(fd.get("description") ?? "").trim(), spec: String(fd.get("spec") ?? "").trim(),
    price, compare_at_price: num(fd.get("compare_at_price")), sachet_count: Math.max(1, Math.floor(Number(fd.get("sachet_count")) || 12)),
    sachet_weight_g: num(fd.get("sachet_weight_g")), glow: String(fd.get("glow") ?? "").trim() || "rgba(218,252,105,0.3)",
    chips: String(fd.get("chips") ?? "").split("\n").map((s) => s.trim()).filter(Boolean),
    compare_spec: String(fd.get("compare_spec") ?? "").trim(),
    facts: lines(String(fd.get("facts") ?? ""), ":").map((l) => ({ label: l.a, value: l.b && l.b.toUpperCase() !== "TBC" ? l.b : null })),
    ingredients: nullable(fd.get("ingredients")), allergens: nullable(fd.get("allergens")), warning: nullable(fd.get("warning")),
    how_to: lines(String(fd.get("how_to") ?? ""), "|").map((l) => ({ title: l.a, text: l.b })),
    why: lines(String(fd.get("why") ?? ""), "|").map((l) => ({ title: l.a, text: l.b })),
    faqs: lines(String(fd.get("faqs") ?? ""), "|").map((l) => ({ q: l.a, a: l.b })),
    bundle_items: bundle, seo_title: nullable(fd.get("seo_title")), seo_description: nullable(fd.get("seo_description")),
    status: ["active", "draft", "archived"].includes(String(fd.get("status"))) ? String(fd.get("status")) : "draft",
    updated_at: new Date().toISOString(),
  };

  try {
    if (id) {
      const before = must(await db.from("products").select("price, status, slug").eq("id", id).single()) as Row;
      const ver = Number(fd.get("version"));
      const upd = db.from("products").update(row).eq("id", id);
      if (ver > 0) upd.ifVersion(ver); // two admins editing the same product: the second save is refused, not silently merged
      must(await upd);
      await audit(admin, "product_update", "product", id, { name, price: { from: Number(before.price), to: price }, status: { from: before.status, to: row.status } });
      refresh(id);
      return { ok: "Saved. The storefront will update within a moment." };
    }
    const count = (must(await db.from("products").select("id")) as Row[]).length;
    const created = must(await db.from("products").insert({ ...row, og_image: null, sort: count }).select().single()) as Row;
    must(await db.from("inventory_items").insert({ product_id: created.id, sku: `MIEL-${slug.toUpperCase()}`, on_hand: 0, low_stock_threshold: 10 }));
    await audit(admin, "product_create", "product", created.id, { name });
    refresh(created.id);
    redirect(`/admin/products/${created.id}?created=1`);
  } catch (e) {
    if ((e as Error).message === "NEXT_REDIRECT" || (e as { digest?: string }).digest?.startsWith("NEXT_REDIRECT")) throw e;
    const m = (e as Error).message;
    return { error: /duplicate|unique/i.test(m) ? "That slug is already used by another product." : m };
  }
}

export async function archiveProduct(_p: ActionState, fd: FormData): Promise<ActionState> {
  const admin = await requirePerm("products.write");
  const id = String(fd.get("id"));
  const to = fd.get("restore") === "1" ? "draft" : "archived";
  must(await getDb().from("products").update({ status: to, updated_at: new Date().toISOString() }).eq("id", id));
  await audit(admin, to === "archived" ? "product_archive" : "product_restore", "product", id);
  refresh(id);
  return { ok: to === "archived" ? "Archived. It's hidden from the store but nothing was deleted." : "Restored as a draft." };
}

/**
 * Saves the whole photo list of a product (upload, replace, delete, swap, reorder, primary, alt text, role, focal point are edits of the draft in the
 * browser; this is the one save). Owner and manager. Stale-save protected by the signature of the rows the page was opened on, audited, and the storefront is
 * revalidated so the change is live at once. Uploaded files that nothing uses any more are removed from the volume.
 */
export async function saveProductImages(_p: ActionState, fd: FormData): Promise<ActionState> {
  return orFail(() => saveProductImagesImpl(fd));
}

async function saveProductImagesImpl(fd: FormData): Promise<ActionState> {
  const admin = await requirePerm("products.write");
  const productId = String(fd.get("product_id") ?? "");
  let raw: unknown;
  try {
    raw = JSON.parse(String(fd.get("payload") ?? ""));
  } catch {
    return { error: "Nothing to save." };
  }
  const items = cleanItems(productId, raw);
  let card;
  if (fd.has("card")) {
    try {
      card = cleanCard(JSON.parse(String(fd.get("card"))));
    } catch (e) {
      return { error: e instanceof SyntaxError ? "Nothing to save." : (e as Error).message };
    }
  }
  const r = saveImages(productId, items, String(fd.get("sig") ?? ""), card);
  removeUnused(r.unused);
  await audit(admin, "product_images_save", "product", productId, { photos: items.length, added: r.added, removed: r.removed, changed: r.changed, reordered: r.reordered, primary: items[0]?.src, ...(r.card ? { card: card?.src || "primary photo" } : {}) });
  refresh(productId);
  const bits = [r.added && `${r.added} added`, r.removed && `${r.removed} removed`, r.changed && `${r.changed} edited`, r.reordered && "order changed", r.card && "card image changed"].filter(Boolean);
  return { ok: bits.length ? `Photos saved (${bits.join(", ")}). Live on the store.` : "Nothing changed." };
}
