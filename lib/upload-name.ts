/**
 * The names of the files the admin uploads create on the volume (DATA_DIR/uploads), and the `src` value stored in the records. No imports: screens
 * that only need to recognise a name (the dashboard's image health) must not load the image library.
 */
export const FILE_RE = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})-(480|768|1080|1440|1600|1920)\.(avif|webp)$/;
/** Hero slideshow background videos: hero-<uuid>.mp4|webm (lib/hero-storage.ts). */
export const VIDEO_RE = /^hero-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(mp4|webm)$/;

/** Parse a stored upload src: `/uploads/<id>@<widths>@<W>x<H>`. */
export function parseUpload(src: string): { id: string; widths: number[]; width: number; height: number } | null {
  const m = src.match(/^\/uploads\/([0-9a-f-]{36})@([\d-]+)@(\d+)x(\d+)$/);
  if (!m) return null;
  return { id: m[1], widths: m[2].split("-").map(Number), width: Number(m[3]), height: Number(m[4]) };
}
