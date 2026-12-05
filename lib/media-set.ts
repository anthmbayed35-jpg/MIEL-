import "server-only";
import fs from "node:fs";
import path from "node:path";

/**
 * The responsive srcset of a supplied /media/lifestyle image, when the smaller copies made by `npm run media:sizes` exist
 * (checked on every request, like the rest of lib/media.ts; 4:5 files at 480/768/1080 px, 16:9 files at 768/1280/1920 px). null = use the single file.
 */
export function mediaSrcSet(src: string): string | null {
  const m = src.match(/^(\/media\/(?:lifestyle\/[a-z-]+-\d|slides\/[a-z-]+))-(4x5|16x9)\.webp$/);
  if (!m) return null;
  const sizes = m[2] === "4x5" ? [480, 768] : [768, 1280];
  const full = m[2] === "4x5" ? 1080 : 1920;
  const ok = sizes.every((w) => fs.existsSync(path.join(/* turbopackIgnore: true */ process.cwd(), "public", `${m[1]}-${m[2]}-${w}.webp`)));
  const set = ok ? [...sizes.map((w) => `${m[1]}-${m[2]}-${w}.webp ${w}w`), `${src} ${full}w`].join(", ") : null;
  return set;
}
