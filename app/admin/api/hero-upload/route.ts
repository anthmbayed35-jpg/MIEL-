import { NextResponse } from "next/server";
import { getAdmin } from "@/lib/auth";
import { can } from "@/lib/roles";
import { ImageError } from "@/lib/storage";
import { saveHeroImage, saveHeroVideo, type HeroKind } from "@/lib/hero-storage";

export const dynamic = "force-dynamic";

const KINDS = ["bg", "phone", "cutout", "second", "poster", "video"] as const;

/**
 * Upload for the hero slideshow editor (multipart: `file` + `kind`). Admin session with content.manage only, same-origin only.
 * Backgrounds and posters become 1920 px, phone backgrounds 1080x1350, cut-outs up to 1200 px (lib/hero-storage.ts). Returns { src }.
 * The file is stored immediately; a file that ends up unused is removed when the slideshow is saved.
 */
export async function POST(req: Request) {
  const admin = await getAdmin();
  if (!admin) return NextResponse.json({ error: "Sign in again." }, { status: 401 });
  if (!can(admin.role, "content.manage")) return NextResponse.json({ error: "Not allowed." }, { status: 403 });
  const origin = req.headers.get("origin");
  if (origin && new URL(origin).host !== req.headers.get("host")) return NextResponse.json({ error: "Not allowed." }, { status: 403 });
  try {
    const fd = await req.formData();
    const kind = String(fd.get("kind"));
    const file = fd.get("file");
    if (!(KINDS as readonly string[]).includes(kind) || !(file instanceof File)) return NextResponse.json({ error: "Choose a file." }, { status: 400 });
    const src = kind === "video" ? await saveHeroVideo(file) : await saveHeroImage(file, kind === "second" ? "cutout" : kind === "poster" ? "bg" : (kind as HeroKind));
    return NextResponse.json({ src });
  } catch (e) {
    if (e instanceof ImageError) return NextResponse.json({ error: e.message }, { status: 400 });
    return NextResponse.json({ error: "Upload failed." }, { status: 500 });
  }
}
