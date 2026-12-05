import "server-only";
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { uploadsDir } from "./db";
import { parseUpload } from "./storage";

/**
 * The primary photo of a product as a small PNG data URL for the generated share image (Open Graph), or null when its file cannot be found.
 * Built-in photos are read from /public/images/products, uploads from the volume (the widest file up to 1080 px).
 */
export async function primaryPngDataUrl(src: string, height = 520): Promise<string | null> {
  let file: string | null = null;
  const up = parseUpload(src);
  if (up) {
    const w = [...up.widths].filter((x) => x <= 1080).pop() ?? up.widths[0];
    file = path.join(/* turbopackIgnore: true */ uploadsDir(), `${up.id}-${w}.webp`);
  } else if (/^\/images\/products\/[\w-]+\/[\w-]+$/.test(src)) {
    file = path.join(/* turbopackIgnore: true */ process.cwd(), "public", `${src}-1080.webp`);
  }
  if (!file || !fs.existsSync(file)) return null;
  try {
    const buf = await sharp(file).resize({ height, width: 700, fit: "inside" }).png().toBuffer();
    return `data:image/png;base64,${buf.toString("base64")}`;
  } catch {
    return null;
  }
}
