import "server-only";
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { photoMeta } from "@/config/photos.generated";
import { getEngine, uploadsDir } from "./db";
import { whyBroken } from "./image-health";
import { removeUnused } from "./product-images";
import { FILE_RE, parseUpload } from "./storage";

/**
 * THE MEDIA LIBRARY: every picture the store has (the built-in product photos and everything uploaded in the admin, which lives on the volume in
 * DATA_DIR/uploads), where each one is used (product photos, hero slides, gallery content) and "replace everywhere": one new file takes the place of an
 * old one in every record that points at it, keeping positions and alt texts.
 */
export type Usage = { area: string; label: string; href: string };
export type LibraryItem = { src: string; title: string; builtin: boolean; width: number; height: number; bytes: number; usages: Usage[]; broken: string | null };

const HERO_FIELDS = [["bg", "background"], ["bgPhone", "phone background"], ["poster", "video poster"], ["product", "product image"], ["second", "sachets image"]] as const;

function usageMap(): Map<string, Usage[]> {
  const sqlite = getEngine().sqlite;
  const map = new Map<string, Usage[]>();
  const add = (src: unknown, u: Usage) => {
    if (typeof src !== "string" || !src) return;
    map.set(src, [...(map.get(src) ?? []), u]);
  };
  const names = new Map((sqlite.prepare("SELECT id, name FROM products").all() as { id: string; name: string }[]).map((p) => [p.id, p.name]));
  for (const i of sqlite.prepare("SELECT product_id, src, sort FROM product_images").all() as { product_id: string; src: string; sort: number }[])
    add(i.src, { area: "Product photo", label: `${names.get(i.product_id) ?? "Product"}, photo ${i.sort + 1}`, href: `/admin/products/${i.product_id}` });
  for (const p of sqlite.prepare("SELECT id, name, card_src FROM products WHERE card_src IS NOT NULL").all() as { id: string; name: string; card_src: string }[])
    add(p.card_src, { area: "Product photo", label: `${p.name}, card image`, href: `/admin/products/${p.id}` });
  const hero = sqlite.prepare("SELECT value FROM pages_content WHERE key = 'hero_slides'").get() as { value: string } | undefined;
  try {
    for (const s of (hero ? JSON.parse(hero.value).slides : []) as Record<string, string>[]) for (const [k, l] of HERO_FIELDS) add(s[k], { area: "Hero slide", label: `${s.name ?? s.id}, ${l}`, href: "/admin/storefront/hero" });
  } catch {
    /* an unreadable record is reported by the image health check */
  }
  const gallery = sqlite.prepare("SELECT value FROM pages_content WHERE key = 'gallery'").get() as { value: string } | undefined;
  try {
    for (const g of (gallery ? JSON.parse(gallery.value) : []) as { src?: string; id?: string }[]) add(g.src, { area: "Gallery", label: `Gallery picture ${g.id ?? ""}`, href: "/admin/marketing/content" });
  } catch {
    /* not a list */
  }
  return map;
}

const bytesOf = (files: string[]) => files.reduce((n, f) => n + (fs.existsSync(f) ? fs.statSync(f).size : 0), 0);

export async function listLibrary(): Promise<LibraryItem[]> {
  const use = usageMap();
  const dir = uploadsDir();
  const out: LibraryItem[] = [];
  const seen = new Set<string>();

  // uploads on the volume: referenced by a record, or lying there unused
  const onDisk = new Map<string, number[]>();
  if (fs.existsSync(dir))
    for (const f of fs.readdirSync(dir)) {
      const m = f.match(FILE_RE);
      if (m && m[3] === "webp") onDisk.set(m[1], [...(onDisk.get(m[1]) ?? []), Number(m[2])]);
    }
  const upload = (src: string, usages: Usage[]) => {
    const u = parseUpload(src);
    if (!u) return;
    seen.add(u.id);
    const files = u.widths.map((w) => path.join(/* turbopackIgnore: true */ dir, `${u.id}-${w}.webp`));
    out.push({ src, title: usages[0]?.label ?? `Unused upload ${u.id.slice(0, 8)}`, builtin: false, width: u.width, height: u.height, bytes: bytesOf(files), usages, broken: whyBroken(src) });
  };
  for (const [src, usages] of use) if (parseUpload(src)) upload(src, usages);
  for (const [id, widths] of onDisk) {
    if (seen.has(id)) continue;
    const ws = widths.sort((a, b) => a - b);
    const meta = await sharp(path.join(/* turbopackIgnore: true */ dir, `${id}-${ws[ws.length - 1]}.webp`)).metadata().catch(() => null);
    const w = ws[ws.length - 1];
    upload(`/uploads/${id}@${ws.join("-")}@${w}x${meta?.width && meta.height ? Math.round((w * meta.height) / meta.width) : w}`, []);
  }

  // the built-in photos (the pipeline in assets-src)
  for (const [src, m] of Object.entries(photoMeta)) {
    const big = m.widths[m.widths.length - 1];
    const file = path.join(/* turbopackIgnore: true */ process.cwd(), "public", `${src}-${big}.webp`);
    out.push({ src, title: src.split("/").pop() ?? src, builtin: true, width: m.width, height: m.height, bytes: bytesOf([file]), usages: use.get(src) ?? [], broken: whyBroken(src) });
  }
  // addresses that records point at but that are neither an upload nor a built-in photo (a missing file shows up here)
  for (const [src, usages] of use) if (!parseUpload(src) && !photoMeta[src] && /^\/(images|media)\//.test(src)) out.push({ src, title: src.split("/").pop() ?? src, builtin: true, width: 0, height: 0, bytes: 0, usages, broken: whyBroken(src) });
  return out.sort((a, b) => Number(!!b.broken) - Number(!!a.broken) || b.usages.length - a.usages.length || a.title.localeCompare(b.title));
}

/**
 * Replaces one picture by another in every record: product photos, the saved hero slideshow and the gallery content. Positions, alt text, roles and
 * everything else stay. All in one transaction; the old upload's files are removed afterwards when nothing uses them any more.
 * Returns how many places changed.
 */
export function replaceEverywhere(oldSrc: string, newSrc: string): { products: number; slides: number; gallery: number } {
  if (oldSrc === newSrc) throw new Error("Choose a different picture.");
  if (!parseUpload(newSrc)) throw new Error("Upload the new picture first.");
  const broken = whyBroken(newSrc);
  if (broken) throw new Error(`The new picture ${broken}.`);
  const engine = getEngine();
  const result = engine.tx(() => {
    const sqlite = engine.sqlite;
    const products = sqlite.prepare("UPDATE product_images SET src = ?, version = version + 1 WHERE src = ?").run(newSrc, oldSrc).changes + sqlite.prepare("UPDATE products SET card_src = ? WHERE card_src = ?").run(newSrc, oldSrc).changes;
    let slides = 0;
    let gallery = 0;
    const swap = (key: string, fix: (v: unknown) => number) => {
      const row = sqlite.prepare("SELECT value, version FROM pages_content WHERE key = ?").get(key) as { value: string; version: number } | undefined;
      if (!row || !row.value.includes(oldSrc)) return;
      const rec = JSON.parse(row.value);
      const n = fix(rec);
      if (n) sqlite.prepare("UPDATE pages_content SET value = ?, updated_at = ?, version = version + 1 WHERE key = ?").run(JSON.stringify(rec), new Date().toISOString(), key);
    };
    swap("hero_slides", (rec) => {
      for (const s of (rec as { slides?: Record<string, unknown>[] }).slides ?? []) for (const [k] of HERO_FIELDS) if (s[k] === oldSrc) (s[k] = newSrc), slides++;
      return slides;
    });
    swap("gallery", (rec) => {
      for (const g of (Array.isArray(rec) ? rec : []) as Record<string, unknown>[]) if (g.src === oldSrc) (g.src = newSrc), gallery++;
      return gallery;
    });
    if (!products && !slides && !gallery) throw new Error("Nothing uses that picture, so there is nothing to replace.");
    return { products, slides, gallery };
  });
  removeUnused([oldSrc]);
  return result;
}
