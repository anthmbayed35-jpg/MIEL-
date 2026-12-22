import "server-only";
import fs from "node:fs";
import path from "node:path";
import { getEngine, uploadsDir } from "./db";
import { parseUpload, VIDEO_RE } from "./upload-name";
import { allSlots } from "@/config/media";

/**
 * IMAGE HEALTH: does every picture the store points at really exist? Checked from the records themselves (product photos, the saved hero slideshow,
 * share images, the "Fueled by you" gallery), against the files on disk: built-in photos in /public, admin uploads on the volume (DATA_DIR/uploads),
 * /media files in /public/media. An https address is not fetched (counted as external). The empty media slots are only listed as notes: they are
 * meant to be empty and fall back to the existing pictures.
 */
export type ImageProblem = { area: "Product photo" | "Hero slide" | "Share image" | "Gallery"; label: string; src: string; why: string; href: string };
export type ImageHealth = { checked: number; external: number; problems: ImageProblem[]; notes: string[] };

const pub = (p: string) => path.join(/* turbopackIgnore: true */ process.cwd(), "public", p);

/** Why an image src does not resolve, or null when it does. */
export function whyBroken(src: string): string | null {
  if (!src) return "empty address";
  if (/^https:\/\//.test(src)) return null;
  const up = parseUpload(src);
  if (up) {
    for (const w of up.widths) if (!fs.existsSync(path.join(/* turbopackIgnore: true */ uploadsDir(), `${up.id}-${w}.webp`))) return `the uploaded file is missing from the volume (${up.id}-${w}.webp)`;
    return null;
  }
  const video = src.match(/^\/uploads\/(hero-[0-9a-f-]{36}\.(?:mp4|webm))$/);
  if (video) return VIDEO_RE.test(video[1]) && fs.existsSync(path.join(/* turbopackIgnore: true */ uploadsDir(), video[1])) ? null : "the uploaded video is missing from the volume";
  if (/^\/images\/products\/[\w-]+\/[\w-]+$/.test(src)) {
    // a built-in photo is made by `npm run images` as a set (480, 768 and 1080 px, AVIF and WebP): the smallest and the largest stand for the set
    for (const w of [480, 1080]) if (!fs.existsSync(pub(`${src}-${w}.webp`))) return `the file ${src}-${w}.webp is missing (deleted, or never made by npm run images)`;
    return null;
  }
  if (/^\/(media|images)\/[\w./-]+$/.test(src)) return fs.existsSync(pub(src)) ? null : "the file is missing from /public";
  return "an address the site cannot serve";
}

export function imageHealth(): ImageHealth {
  const sqlite = getEngine().sqlite;
  const problems: ImageProblem[] = [];
  let checked = 0;
  let external = 0;
  const check = (area: ImageProblem["area"], label: string, src: string | null | undefined, href: string) => {
    if (!src) return;
    if (/^https:\/\//.test(src)) {
      external++;
      return;
    }
    checked++;
    const why = whyBroken(src);
    if (why) problems.push({ area, label, src, why, href });
  };

  const products = sqlite.prepare("SELECT id, name, og_image FROM products").all() as { id: string; name: string; og_image: string | null }[];
  const names = new Map(products.map((p) => [p.id, p.name]));
  for (const i of sqlite.prepare("SELECT product_id, kind, src, sort FROM product_images ORDER BY product_id, sort").all() as { product_id: string; kind: string; src: string; sort: number }[])
    check("Product photo", `${names.get(i.product_id) ?? "Unknown product"}, image ${i.sort + 1} (${i.kind})`, i.src, `/admin/products/${i.product_id}`);
  for (const p of products) if (p.og_image) check("Share image", `${p.name}, share image`, p.og_image, `/admin/products/${p.id}`);

  for (const p of sqlite.prepare("SELECT id, name, card_src FROM products").all() as { id: string; name: string; card_src: string | null }[]) check("Product photo", `${p.name}, card image`, p.card_src, `/admin/products/${p.id}`);

  const hero = sqlite.prepare("SELECT value FROM pages_content WHERE key = 'hero_slides'").get() as { value: string } | undefined;
  if (hero) {
    try {
      const rec = JSON.parse(hero.value) as { slides?: Record<string, string | null>[] };
      for (const s of rec.slides ?? []) {
        const n = `Slide "${s.name ?? s.id}"`;
        for (const [k, l] of [["bg", "background"], ["bgPhone", "phone background"], ["video", "video"], ["poster", "video poster"], ["product", "product image"], ["second", "sachets image"]] as const) check("Hero slide", `${n}, ${l}`, s[k], "/admin/storefront/hero");
      }
    } catch {
      problems.push({ area: "Hero slide", label: "Hero slideshow record", src: "", why: "the saved slideshow cannot be read", href: "/admin/storefront/hero" });
    }
  }
  const gallery = sqlite.prepare("SELECT value FROM pages_content WHERE key = 'gallery'").get() as { value: string } | undefined;
  if (gallery) {
    try {
      for (const g of (JSON.parse(gallery.value) as { src?: string; id?: string }[]) ?? []) check("Gallery", `Gallery picture ${g.id ?? ""}`, g.src, "/admin/marketing/content");
    } catch {
      /* not a list: nothing to check */
    }
  }
  const notes = allSlots().filter((s) => /\.(webp|jpg)$/.test(s.path) && !fs.existsSync(pub(s.path)) && /lifestyle|slides|products|cta/.test(s.path)).map((s) => `${s.path} is empty (the site uses its fallback)`);
  return { checked, external, problems, notes };
}
