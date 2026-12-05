import type { Product } from "./products";
import { forbiddenWord } from "./copy-rules";
import { copyFor } from "./copy";

/**
 * Collections: pages that list products (the one that ships is THE LINEUP at /collections/the-lineup). Until somebody saves (Admin > Storefront >
 * Collections, record \`pages_content\` key \`collections\`) the default collection is built at request time from the products in their admin order, so
 * nothing is written for it and a deploy can never overwrite an edited one. A saved collection lists the products in its order with a show/hide flag;
 * a product that is not in the list yet (added after the last save) is appended, shown, so new products never disappear by accident.
 * The first collection (id "lineup") is the primary one: "See all products", "SHOP THE LINEUP" and the breadcrumbs point at it.
 */
export type CollectionItem = { productId: string; visible: boolean };
export type Collection = { id: string; handle: string; title: string; line: string; seoTitle: string; seoDescription: string; items: CollectionItem[] };

export const PRIMARY_ID = "lineup";
export const DEFAULT_HANDLE = "the-lineup";
export const MAX_COLLECTIONS = 6;
export const RESERVED_HANDLES = ["new", "admin", "api"];
export const LIMITS = { title: 40, line: 140, seoTitle: 70, seoDescription: 160 };
export const collectionPath = (handle: string) => `/collections/${handle}`;
export const LINEUP_PATH = collectionPath(DEFAULT_HANDLE);

const str = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");

/** The default primary collection: all products, in the order of the product list. */
export function defaultCollection(products: Product[], claims?: boolean): Collection {
  const c = (claims === undefined ? copyFor(true) : copyFor(claims)).collection;
  return {
    id: PRIMARY_ID,
    handle: DEFAULT_HANDLE,
    title: c.title,
    line: c.line,
    seoTitle: c.seoTitle,
    seoDescription: c.seoDescription,
    items: products.map((p) => ({ productId: p.id, visible: true })),
  };
}

/** Cleans untrusted JSON into collections (unknown fields dropped, lengths cut, at most MAX_COLLECTIONS, the primary one always first). */
export function sanitizeCollections(raw: unknown): Collection[] {
  const list = Array.isArray((raw as { collections?: unknown })?.collections) ? ((raw as { collections: Record<string, unknown>[] }).collections) : [];
  const seen = new Set<string>();
  const out: Collection[] = [];
  for (const x of list.slice(0, MAX_COLLECTIONS)) {
    let id = /^[\w-]{1,30}$/.test(String(x?.id)) ? String(x.id) : `c-${Math.random().toString(36).slice(2, 7)}`;
    if (seen.has(id)) id = `${id}-${out.length}`;
    seen.add(id);
    const items: CollectionItem[] = [];
    const ids = new Set<string>();
    for (const it of Array.isArray(x?.items) ? (x.items as Record<string, unknown>[]) : []) {
      const productId = typeof it?.productId === "string" ? it.productId : "";
      if (!productId || ids.has(productId)) continue;
      ids.add(productId);
      items.push({ productId, visible: it.visible !== false });
    }
    out.push({
      id,
      handle: str(x?.handle, 40).toLowerCase(),
      title: str(x?.title, LIMITS.title),
      line: str(x?.line, LIMITS.line),
      seoTitle: str(x?.seoTitle, LIMITS.seoTitle),
      seoDescription: str(x?.seoDescription, LIMITS.seoDescription),
      items,
    });
  }
  // the primary collection is always there and always first
  const i = out.findIndex((c) => c.id === PRIMARY_ID);
  if (i > 0) out.unshift(out.splice(i, 1)[0]);
  return out;
}

/** Everything wrong with the collections, as sentences. Empty = they can be saved. */
export function validateCollections(list: Collection[], rawCount = list.length): string[] {
  const errs: string[] = [];
  if (rawCount > MAX_COLLECTIONS) errs.push(`At most ${MAX_COLLECTIONS} collections.`);
  if (!list.some((c) => c.id === PRIMARY_ID)) errs.push("The Lineup collection cannot be removed.");
  const handles = new Set<string>();
  list.forEach((c, i) => {
    const n = `Collection ${i + 1} (${c.title || c.handle || "untitled"})`;
    if (!c.title) errs.push(`${n}: add a title.`);
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(c.handle) || c.handle.length < 2) errs.push(`${n}: the URL handle uses lowercase letters, numbers and dashes (for example the-lineup).`);
    else if (RESERVED_HANDLES.includes(c.handle)) errs.push(`${n}: "${c.handle}" is reserved, choose another handle.`);
    else if (handles.has(c.handle)) errs.push(`${n}: another collection already uses the handle "${c.handle}".`);
    handles.add(c.handle);
    for (const w of [c.title, c.line, c.seoTitle, c.seoDescription]) {
      const bad = w ? forbiddenWord(w) : null;
      if (bad) errs.push(`${n}: "${bad}" is not allowed in storefront wording (no medical claims, no offers or scarcity).`);
    }
  });
  return errs;
}

export type ResolvedCollection = Omit<Collection, "items"> & { products: Product[]; items: { product: Product; visible: boolean }[] };

/** A collection with its products: saved order first, then any product added since (shown). `products` = the shown ones, in order. */
export function resolveCollection(c: Collection, all: Product[]): ResolvedCollection {
  const byId = new Map(all.map((p) => [p.id, p]));
  const items: { product: Product; visible: boolean }[] = [];
  const used = new Set<string>();
  for (const it of c.items) {
    const product = byId.get(it.productId);
    if (!product || used.has(product.id)) continue; // a product removed from the store drops out
    used.add(product.id);
    items.push({ product, visible: it.visible });
  }
  for (const p of all) if (!used.has(p.id)) items.push({ product: p, visible: true });
  return { ...c, items, products: items.filter((i) => i.visible).map((i) => i.product) };
}

/** Every collection the storefront has: the saved ones, or the default primary one. */
export function allCollections(saved: Collection[] | null, products: Product[]): ResolvedCollection[] {
  const list = saved?.length ? saved : [defaultCollection(products)];
  return list.map((c) => resolveCollection(c, products));
}
