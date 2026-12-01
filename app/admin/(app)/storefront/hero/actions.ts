"use server";

import { revalidatePath } from "next/cache";
import { orFail } from "@/lib/version";
import { saveVersioned } from "@/lib/versioned";
import { audit } from "@/lib/audit";
import { requirePerm } from "@/lib/auth";
import { getDb, must, type Row } from "@/lib/db";
import { deleteHeroFile, heroFiles } from "@/lib/hero-storage";
import { sanitizeRecord, validateRecord, MAX_SLIDES, type SlideshowRecord } from "@/config/hero-slides";
import type { ActionState } from "@/components/admin/ActionForm";

/**
 * Saves the whole hero slideshow (settings + slides) as one record, `pages_content` key `hero_slides`. The form carries the record's version
 * (stale-save protection). Validation is the same code the editor shows live: required headline and button on enabled slides, length limits,
 * no medical-claim, offer or scarcity wording. Uploaded files that the new record no longer uses are removed from the volume.
 */
export async function saveHeroSlides(_p: ActionState, fd: FormData): Promise<ActionState> {
  return orFail(() => saveImpl(fd));
}

async function saveImpl(fd: FormData): Promise<ActionState> {
  const admin = await requirePerm("content.manage");
  let raw: unknown;
  try {
    raw = JSON.parse(String(fd.get("payload") ?? ""));
  } catch {
    return { error: "Nothing to save." };
  }
  const rawCount = Array.isArray((raw as { slides?: unknown })?.slides) ? (raw as { slides: unknown[] }).slides.length : 0;
  const rec: SlideshowRecord = sanitizeRecord(raw);
  const errors = validateRecord(rec, rawCount);
  if (errors.length) return { error: errors.join(" ") };
  if (rawCount > MAX_SLIDES) return { error: `At most ${MAX_SLIDES} slides.` };

  const before = (must(await getDb().from("pages_content").select("*").eq("key", "hero_slides")) as Row[])[0]?.value as SlideshowRecord | undefined;
  saveVersioned("pages_content", "hero_slides", rec, fd);
  const keep = heroFiles(rec.slides);
  for (const f of heroFiles(before?.slides ?? [])) if (!keep.has(f)) deleteHeroFile(f);

  await audit(admin, "hero_slides_update", "content", "hero_slides", { slides: rec.slides.length, enabled: rec.slides.filter((s) => s.enabled).length, autoplay: rec.settings.autoplay });
  revalidatePath("/", "layout");
  revalidatePath("/admin/storefront/hero");
  return { ok: "Slideshow saved. It is live on the home page." };
}
