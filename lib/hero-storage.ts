import "server-only";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import sharp, { type Metadata } from "sharp";
import { uploadsDir } from "./db";
import { deleteUpload, ImageError, MAX_BYTES, MAX_SIDE, parseUpload } from "./storage";

/**
 * Hero slideshow media on the volume (same folder, same serving route and same validation as the product images).
 * What each image slot is made into: widths (never upscaled), an optional exact crop, transparency kept, and a byte budget for the largest WebP.
 */
export type HeroKind = "bg" | "phone" | "cutout";
export const HERO_SPEC: Record<HeroKind, { widths: number[]; crop?: [number, number]; max: number; budget: number; minSide: number }> = {
  bg: { widths: [480, 768, 1080, 1440, 1920], max: 1920, budget: 300_000, minSide: 600 },
  phone: { widths: [480, 768, 1080], crop: [1080, 1350], max: 1080, budget: 250_000, minSide: 600 },
  cutout: { widths: [480, 768, 1080], max: 1080, budget: 300_000, minSide: 480 },
};
export const MAX_VIDEO_BYTES = 12 * 1024 * 1024;

/**
 * Saves a hero slideshow image: validated like every upload (real JPG/PNG/WebP, size, no decompression bomb, EXIF dropped), resized to its slot
 * (backgrounds 1920 px wide, phone backgrounds cropped to 1080x1350, cut-outs up to 1080 px), WebP quality lowered until the largest file fits
 * its budget, AVIF alongside. Transparency is kept. Returns the `/uploads/<id>@widths@WxH` value that components/Photo.tsx understands.
 */
export async function saveHeroImage(file: File, kind: HeroKind): Promise<string> {
  const spec = HERO_SPEC[kind];
  if (!file || !file.size) throw new ImageError("Choose an image file.");
  if (file.size > MAX_BYTES) throw new ImageError("That image is over 8 MB.");
  const input = Buffer.from(await file.arrayBuffer());
  let meta: Metadata;
  try {
    meta = await sharp(input, { limitInputPixels: 64_000_000 }).metadata();
  } catch {
    throw new ImageError("That file is not a valid image (use JPG, PNG or WebP).");
  }
  if (!meta.format || !["jpeg", "png", "webp"].includes(meta.format)) throw new ImageError("Only JPG, PNG or WebP images are allowed.");
  const rotated = (meta.orientation ?? 1) >= 5;
  const w0 = (rotated ? meta.height : meta.width) ?? 0;
  const h0 = (rotated ? meta.width : meta.height) ?? 0;
  if (Math.min(w0, h0) < spec.minSide) throw new ImageError(`The image is too small. Use at least ${spec.minSide}px on the short side.`);
  if (Math.max(w0, h0) > MAX_SIDE) throw new ImageError(`The image is too large. Use at most ${MAX_SIDE}px on the long side.`);

  const widths = spec.widths.filter((w) => w <= w0); // only the widths the uploads route serves (480/768/1080/1440/1600/1920), never upscaled
  const top = widths[widths.length - 1];
  const outH = spec.crop ? Math.round((top * spec.crop[1]) / spec.crop[0]) : Math.round((top * h0) / w0);
  const make = (w: number) => {
    const p = sharp(input, { limitInputPixels: 64_000_000 }).rotate();
    return spec.crop ? p.resize({ width: w, height: Math.round((w * spec.crop[1]) / spec.crop[0]), fit: "cover", position: "attention" }) : p.resize({ width: w, withoutEnlargement: true });
  };
  const id = crypto.randomUUID();
  const dir = uploadsDir();
  fs.mkdirSync(/* turbopackIgnore: true */ dir, { recursive: true });
  const src = `/uploads/${id}@${widths.join("-")}@${top}x${outH}`;
  try {
    let q = 82;
    let probe = await make(top).webp({ quality: q }).toBuffer();
    while (probe.length > spec.budget && q > 40) {
      q -= 8;
      probe = await make(top).webp({ quality: q }).toBuffer();
    }
    for (const w of widths) {
      await make(w).webp({ quality: q }).toFile(path.join(/* turbopackIgnore: true */ dir, `${id}-${w}.webp`));
      await make(w).avif({ quality: Math.max(35, q - 25), effort: 4 }).toFile(path.join(/* turbopackIgnore: true */ dir, `${id}-${w}.avif`));
    }
  } catch {
    deleteUpload(src);
    throw new ImageError("That file is not a valid image (use JPG, PNG or WebP).");
  }
  return src;
}

/** Saves a hero background video (MP4 or WebM, checked by its first bytes, at most 12 MB) as hero-<uuid>.mp4|webm on the volume. */
export async function saveHeroVideo(file: File): Promise<string> {
  if (!file || !file.size) throw new ImageError("Choose a video file.");
  if (file.size > MAX_VIDEO_BYTES) throw new ImageError("That video is over 12 MB. Compress it first (a looping background should be a few MB).");
  const b = Buffer.from(await file.arrayBuffer());
  const mp4 = b.length > 12 && b.subarray(4, 8).toString("latin1") === "ftyp";
  const webm = b.length > 4 && b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3;
  if (!mp4 && !webm) throw new ImageError("Only MP4 or WebM videos are allowed.");
  const name = `hero-${crypto.randomUUID()}.${mp4 ? "mp4" : "webm"}`;
  const dir = uploadsDir();
  fs.mkdirSync(/* turbopackIgnore: true */ dir, { recursive: true });
  fs.writeFileSync(path.join(/* turbopackIgnore: true */ dir, name), b);
  return `/uploads/${name}`;
}

/** Removes an uploaded hero file (an image set or a video). Built-in photos and /media files are never touched. */
export function deleteHeroFile(src: string) {
  if (parseUpload(src)) return deleteUpload(src);
  const m = src.match(/^\/uploads\/(hero-[0-9a-f-]{36}\.(?:mp4|webm))$/);
  if (m) fs.rmSync(path.join(/* turbopackIgnore: true */ uploadsDir(), m[1]), { force: true });
}

/** Every uploaded file a slideshow record points to. */
export function heroFiles(slides: { bg: string | null; bgPhone: string | null; video: string | null; poster: string | null; product: string | null; second: string | null }[]): Set<string> {
  const out = new Set<string>();
  for (const s of slides) for (const f of [s.bg, s.bgPhone, s.video, s.poster, s.product, s.second]) if (f?.startsWith("/uploads/")) out.add(f);
  return out;
}
