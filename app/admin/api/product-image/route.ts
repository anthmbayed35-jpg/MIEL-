import { NextResponse } from "next/server";
import { getAdmin } from "@/lib/auth";
import { can } from "@/lib/roles";
import { ImageError, saveProductImageInfo } from "@/lib/storage";

export const dynamic = "force-dynamic";

/**
 * Upload for the product photo manager and the Media Library (multipart: `file`, one picture per request so the browser can show progress for each).
 * Admin session with products.write (owner and manager), same-origin only. The picture is validated and re-encoded (EXIF dropped, AVIF + WebP at 480/768/1080/1600
 * px, never upscaled) onto the volume; it only becomes part of a product when the list is saved. Returns { src, width, height, hasAlpha, bytes }.
 */
export async function POST(req: Request) {
  const admin = await getAdmin();
  if (!admin) return NextResponse.json({ error: "Sign in again." }, { status: 401 });
  if (!can(admin.role, "products.write")) return NextResponse.json({ error: "Not allowed." }, { status: 403 });
  const origin = req.headers.get("origin");
  if (origin && new URL(origin).host !== req.headers.get("host")) return NextResponse.json({ error: "Not allowed." }, { status: 403 });
  try {
    const fd = await req.formData();
    const file = fd.get("file");
    if (!(file instanceof File)) return NextResponse.json({ error: "Choose an image file." }, { status: 400 });
    return NextResponse.json(await saveProductImageInfo(file));
  } catch (e) {
    if (e instanceof ImageError) return NextResponse.json({ error: e.message }, { status: 400 });
    return NextResponse.json({ error: "Upload failed." }, { status: 500 });
  }
}
