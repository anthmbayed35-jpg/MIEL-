import "server-only";
import crypto from "node:crypto";
import { getEngine } from "./db";
import { whyBroken } from "./image-health";
import { deleteUpload, parseUpload } from "./storage";
import { STALE_MESSAGE } from "./versioned";

/**
 * The photos of one product, saved as a whole list (Admin > Products > [product] > Images). The page carries a signature of the rows it was opened on;
 * a save from an out-of-date page is refused with STALE_MESSAGE (same protection as the other forms). The first photo is the primary one (lineup cards,
 * collection tiles, menu, cart, order page and share image). Files on the volume that no record points at any more are removed after the save.
 */
export const MAX_IMAGES = 12;
export const IMAGE_KINDS = ["carton", "carton-angle", "sachets", "extra", "pouch-hero", "flat-lay", "sachet-open", "ingredients"] as const;
export type ImageItem = { id?: string; src: string; alt: string; label: string; kind: string; focalX: number; focalY: number };

type Row = { id: string; src: string; alt: string; label: string; kind: string; sort: number; focal_x: number; focal_y: number; version: number };

const rows = (productId: string) =>
  getEngine().sqlite.prepare("SELECT id, src, alt, label, kind, sort, focal_x, focal_y, version FROM product_images WHERE product_id = ? ORDER BY sort, created_at").all(productId) as Row[];

export type CardChoice = { src: string; fit: "cover" | "contain"; focalX: number; focalY: number };
export const cardOf = (productId: string) => {
  const r = getEngine().sqlite.prepare("SELECT card_src, card_fit, card_focal_x, card_focal_y FROM products WHERE id = ?").get(productId) as { card_src: string | null; card_fit: string; card_focal_x: number; card_focal_y: number } | undefined;
  return { src: r?.card_src ?? "", fit: r?.card_fit === "contain" ? ("contain" as const) : ("cover" as const), focalX: r?.card_focal_x ?? 50, focalY: r?.card_focal_y ?? 50 };
};

/** A short signature of the rows (ids, order, files, text, roles, focal points, versions) and the card image: the "version" of the whole list. */
export function imagesSig(productId: string): string {
  return crypto.createHash("sha1").update(JSON.stringify([rows(productId).map((r) => [r.id, r.sort, r.src, r.alt, r.label, r.kind, r.focal_x, r.focal_y, r.version]), cardOf(productId)])).digest("hex").slice(0, 16);
}

/** Does any record still point at this upload (a product photo, the saved slideshow, the gallery content)? */
export function isReferenced(src: string): boolean {
  const u = parseUpload(src);
  const sqlite = getEngine().sqlite;
  if (sqlite.prepare("SELECT 1 FROM product_images WHERE src = ? LIMIT 1").get(src)) return true;
  if (sqlite.prepare("SELECT 1 FROM products WHERE card_src = ? LIMIT 1").get(src)) return true;
  if (!u) return false;
  return !!sqlite.prepare("SELECT 1 FROM pages_content WHERE value LIKE ? LIMIT 1").get(`%${u.id}%`);
}

const clamp = (n: unknown) => Math.min(100, Math.max(0, Math.round(Number(n))));
const defaultLabel = (kind: string) => (kind === "carton" || kind === "carton-angle" ? "CARTON" : kind === "sachets" ? "SACHETS" : "PHOTO");

/** Validates untrusted items: shape, lengths, roles, that every picture exists (built-in or uploaded) and that existing ids belong to this product. */
export function cleanItems(productId: string, raw: unknown): ImageItem[] {
  if (!Array.isArray(raw)) throw new Error("Nothing to save.");
  if (raw.length > MAX_IMAGES) throw new Error(`At most ${MAX_IMAGES} photos per product.`);
  const mine = new Set(rows(productId).map((r) => r.id));
  const seen = new Set<string>();
  return raw.map((x, n) => {
    const o = (x ?? {}) as Record<string, unknown>;
    const src = String(o.src ?? "");
    if (!/^\/(uploads|images\/products)\//.test(src)) throw new Error(`Photo ${n + 1}: choose a picture from this site (upload one).`);
    const broken = whyBroken(src);
    if (broken) throw new Error(`Photo ${n + 1}: ${broken}.`);
    const alt = String(o.alt ?? "").replace(/\s+/g, " ").trim().slice(0, 140);
    if (alt.length < 3) throw new Error(`Photo ${n + 1}: describe the picture in the alt text (at least 3 characters).`);
    const kind = String(o.kind ?? "extra");
    if (!(IMAGE_KINDS as readonly string[]).includes(kind)) throw new Error(`Photo ${n + 1}: unknown role.`);
    const id = o.id ? String(o.id) : undefined;
    if (id) {
      if (!mine.has(id)) throw new Error(`Photo ${n + 1} does not belong to this product. Reload the page.`);
      if (seen.has(id)) throw new Error("A photo is listed twice.");
      seen.add(id);
    }
    const label = String(o.label ?? "").replace(/\s+/g, " ").trim().toUpperCase().slice(0, 24) || defaultLabel(kind);
    return { id, src, alt, label, kind, focalX: clamp(o.focalX ?? 50), focalY: clamp(o.focalY ?? 50) };
  });
}

/** Validates the card image choice: empty (= the primary photo) or a picture that exists on this site. */
export function cleanCard(raw: unknown): CardChoice {
  const o = (raw ?? {}) as Record<string, unknown>;
  const src = String(o.src ?? "");
  if (src) {
    if (!/^\/(uploads|images\/products)\//.test(src)) throw new Error("Card image: choose a picture from this site (upload one).");
    const broken = whyBroken(src);
    if (broken) throw new Error(`Card image: ${broken}.`);
  }
  return { src, fit: o.fit === "contain" ? "contain" : "cover", focalX: clamp(o.focalX ?? 50), focalY: clamp(o.focalY ?? 50) };
}

/** Writes the list in one transaction. Returns what changed (for the audit log and the message) and the uploaded files that are now unused. */
export function saveImages(productId: string, items: ImageItem[], sig: string, card?: CardChoice): { added: number; removed: number; changed: number; reordered: boolean; card: boolean; unused: string[] } {
  const engine = getEngine();
  const unused: string[] = [];
  const result = engine.tx(() => {
    const sqlite = engine.sqlite;
    if (!sqlite.prepare("SELECT 1 FROM products WHERE id = ?").get(productId)) throw new Error("That product no longer exists.");
    if (imagesSig(productId) !== sig) throw new Error(STALE_MESSAGE);
    const before = rows(productId);
    const was = cardOf(productId);
    const cardChanged = !!card && JSON.stringify([card.src, card.fit, card.focalX, card.focalY]) !== JSON.stringify([was.src, was.fit, was.focalX, was.focalY]);
    if (card && cardChanged) {
      // no version bump: the signature covers it, and the product form open on the same page must not go stale
      sqlite.prepare("UPDATE products SET card_src = ?, card_fit = ?, card_focal_x = ?, card_focal_y = ? WHERE id = ?").run(card.src || null, card.fit, card.focalX, card.focalY, productId);
      if (was.src && was.src !== card.src) unused.push(was.src);
    }
    const keep = new Set(items.filter((i) => i.id).map((i) => i.id!));
    let removed = 0;
    for (const r of before) {
      if (keep.has(r.id)) continue;
      sqlite.prepare("DELETE FROM product_images WHERE id = ?").run(r.id);
      unused.push(r.src);
      removed++;
    }
    let added = 0;
    let changed = 0;
    items.forEach((it, n) => {
      const old = it.id ? before.find((r) => r.id === it.id) : undefined;
      if (old) {
        const same = old.src === it.src && old.alt === it.alt && old.label === it.label && old.kind === it.kind && old.focal_x === it.focalX && old.focal_y === it.focalY;
        if (!same || old.sort !== n) {
          sqlite
            .prepare("UPDATE product_images SET src = ?, alt = ?, label = ?, kind = ?, focal_x = ?, focal_y = ?, sort = ?, version = version + 1 WHERE id = ?")
            .run(it.src, it.alt, it.label, it.kind, it.focalX, it.focalY, n, old.id);
        }
        if (!same) changed++;
        if (old.src !== it.src) unused.push(old.src);
      } else {
        sqlite
          .prepare("INSERT INTO product_images (id, product_id, kind, src, alt, label, sort, focal_x, focal_y) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
          .run(crypto.randomUUID(), productId, it.kind, it.src, it.alt, it.label, n, it.focalX, it.focalY);
        added++;
      }
    });
    const order = items.filter((i) => i.id).map((i) => i.id!);
    const reordered = order.join() !== before.filter((r) => keep.has(r.id)).map((r) => r.id).join();
    return { added, removed, changed, reordered, card: cardChanged };
  });
  return { ...result, unused: [...new Set(unused)].filter((s) => !isReferenced(s)) };
}

/** Removes the files of uploads that nothing points at any more (never the built-in photos). */
export function removeUnused(srcs: string[]) {
  for (const s of srcs) if (parseUpload(s) && !isReferenced(s)) deleteUpload(s);
}
