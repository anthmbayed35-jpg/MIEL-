"use server";

import { revalidatePath } from "next/cache";
import { audit } from "@/lib/audit";
import { requirePerm } from "@/lib/auth";
import { replaceEverywhere } from "@/lib/media-library";
import { orFail } from "@/lib/version";
import type { ActionState } from "@/components/admin/ActionForm";

/**
 * "Replace everywhere" (owner and manager): the new picture, already uploaded through /admin/api/product-image, takes the place of the old one in every
 * product photo, hero slide and gallery record that points at it. Positions and alt texts stay. Audited; the storefront is revalidated.
 */
export async function replaceEverywhereAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return orFail(async () => {
    await requirePerm("content.manage");
    const admin = await requirePerm("products.write");
    const oldSrc = String(fd.get("old") ?? "");
    const newSrc = String(fd.get("new") ?? "");
    const r = replaceEverywhere(oldSrc, newSrc);
    await audit(admin, "media_replace_everywhere", "media", oldSrc, { new: newSrc, ...r });
    revalidatePath("/", "layout");
    revalidatePath("/admin/media");
    revalidatePath("/admin/storefront/hero");
    revalidatePath("/admin/products");
    const bits = [r.products && `${r.products} product photo${r.products === 1 ? "" : "s"}`, r.slides && `${r.slides} hero slide picture${r.slides === 1 ? "" : "s"}`, r.gallery && `${r.gallery} gallery picture${r.gallery === 1 ? "" : "s"}`].filter(Boolean);
    return { ok: `Replaced in ${bits.join(", ")}. It is live on the store.` };
  });
}
