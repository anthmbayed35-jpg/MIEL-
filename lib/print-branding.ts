import "server-only";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import sharp from "sharp";
import { getEngine, uploadsDir } from "./db";
import { copy } from "@/config/copy";

/** The logo printed at the top of the invoice and packing slip, on a WHITE page: a dark wordmark derived from the real logo (scripts/make-print-logo.mjs). */
export const DEFAULT_PRINT_LOGO = "/brand/miel-full-print.png";
export const PRINT_LOGO_RE = /^print-logo-[0-9a-f-]{36}\.png$/;
export const PRINT_LOGO_MAX_BYTES = 900 * 1024; // a server action body is limited to 1 MB

export type PrintBranding = { logo: string; custom: boolean; tagline: string; version: number };

export function getPrintBranding(): PrintBranding {
  const row = getEngine().sqlite.prepare("SELECT value, version FROM settings WHERE key = 'print_branding'").get() as { value: string; version: number } | undefined;
  let v: { logo?: string; tagline?: string } = {};
  try {
    v = row ? JSON.parse(row.value) : {};
  } catch {
    v = {};
  }
  const customFile = typeof v.logo === "string" && PRINT_LOGO_RE.test(v.logo) && fs.existsSync(/* turbopackIgnore: true */ path.join(uploadsDir(), v.logo)) ? v.logo : "";
  return {
    logo: customFile ? `/uploads/${customFile}` : DEFAULT_PRINT_LOGO,
    custom: !!customFile,
    tagline: (typeof v.tagline === "string" && v.tagline.trim()) || copy().order.page.print.tagline,
    version: row?.version ?? 0,
  };
}

/** Validates an uploaded logo (PNG, JPEG or WebP, up to 900 KB) and stores it as a PNG (at most 1800 px wide, transparency kept) on the volume. Returns the file name. */
export async function savePrintLogo(file: File): Promise<string> {
  if (file.size > PRINT_LOGO_MAX_BYTES) throw new Error("The logo is too big (900 KB at most). Export a smaller PNG.");
  const buf = Buffer.from(await file.arrayBuffer());
  let meta;
  try {
    meta = await sharp(buf).metadata();
  } catch {
    throw new Error("That file is not an image. Upload a PNG, JPEG or WebP.");
  }
  if (!["png", "jpeg", "webp"].includes(meta.format ?? "") || !meta.width || !meta.height) throw new Error("Upload a PNG, JPEG or WebP image (SVG is not accepted).");
  if (meta.width < 200) throw new Error("The logo is too small to print sharply (at least 200 px wide, 1000 px is better).");
  const out = await sharp(buf).rotate().resize({ width: 1800, withoutEnlargement: true }).png({ compressionLevel: 9 }).toBuffer();
  const name = `print-logo-${crypto.randomUUID()}.png`;
  fs.mkdirSync(uploadsDir(), { recursive: true });
  fs.writeFileSync(/* turbopackIgnore: true */ path.join(uploadsDir(), name), out);
  return name;
}

export function deletePrintLogo(logoUrl: string) {
  const name = logoUrl.replace(/^\/uploads\//, "");
  if (!PRINT_LOGO_RE.test(name)) return;
  try {
    fs.unlinkSync(/* turbopackIgnore: true */ path.join(uploadsDir(), name));
  } catch {
    /* already gone */
  }
}
