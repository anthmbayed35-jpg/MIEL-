import fs from "node:fs";
import path from "node:path";
import { uploadsDir } from "@/lib/db";
import { FILE_RE, VIDEO_RE } from "@/lib/storage";
import { PRINT_LOGO_RE } from "@/lib/print-branding";

const HEADERS = { "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff", "Content-Disposition": "inline" };

/**
 * Serves product images and hero slideshow media from the volume. Public (they are shop photos) but strictly limited: the name must match
 * the exact pattern lib/storage.ts generates (`<uuid>-<width>.avif|webp`, or `hero-<uuid>.mp4|webm` for a hero background video), so there
 * is no directory listing, no other file type and no way to climb out of the folder. Immutable names, so they cache for a year. Videos
 * answer Range requests (browsers need them to play and seek).
 */
export async function GET(req: Request, ctx: { params: Promise<{ file: string }> }) {
  const { file } = await ctx.params;
  if (PRINT_LOGO_RE.test(file)) {
    try {
      const logo = fs.readFileSync(/* turbopackIgnore: true */ path.join(uploadsDir(), file));
      return new Response(new Uint8Array(logo), { headers: { ...HEADERS, "Content-Type": "image/png" } });
    } catch {
      return new Response("Not found", { status: 404 });
    }
  }
  const img = FILE_RE.exec(file);
  const vid = img ? null : VIDEO_RE.exec(file);
  if (!img && !vid) return new Response("Not found", { status: 404 });
  const full = path.join(uploadsDir(), file);
  if (path.dirname(full) !== uploadsDir()) return new Response("Not found", { status: 404 }); // belt and braces
  let data: Buffer;
  try {
    data = fs.readFileSync(/* turbopackIgnore: true */ full);
  } catch {
    return new Response("Not found", { status: 404 });
  }
  if (img) return new Response(new Uint8Array(data), { headers: { ...HEADERS, "Content-Type": img[3] === "avif" ? "image/avif" : "image/webp" } });

  const type = vid![1] === "mp4" ? "video/mp4" : "video/webm";
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") ?? "");
  if (!range) return new Response(new Uint8Array(data), { headers: { ...HEADERS, "Content-Type": type, "Accept-Ranges": "bytes", "Content-Length": String(data.length) } });
  let start = range[1] === "" ? Math.max(0, data.length - Number(range[2])) : Number(range[1]);
  let end = range[1] === "" || range[2] === "" ? data.length - 1 : Math.min(Number(range[2]), data.length - 1);
  if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= data.length) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${data.length}` } });
  start = Math.max(0, start);
  end = Math.min(end, data.length - 1);
  return new Response(new Uint8Array(data.subarray(start, end + 1)), {
    status: 206,
    headers: { ...HEADERS, "Content-Type": type, "Accept-Ranges": "bytes", "Content-Range": `bytes ${start}-${end}/${data.length}`, "Content-Length": String(end - start + 1) },
  });
}
