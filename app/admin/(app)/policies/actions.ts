"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { audit } from "@/lib/audit";
import { requirePerm } from "@/lib/auth";
import { createCustomPage, getPolicyById, markReviewed, resetToDefault, restoreVersion, savePolicyContent, setMessageRead, setPublished } from "@/lib/policies";
import type { ActionState } from "@/components/admin/ActionForm";

const fail = (e: unknown): ActionState => ({ error: e instanceof Error ? e.message : "Something went wrong." });
/** The public pages are rendered per request, so only the admin pages (and the footer links) need a refresh. */
const done = (id?: string) => {
  revalidatePath("/admin/policies");
  if (id) revalidatePath(`/admin/policies/${id}`);
  revalidatePath("/", "layout");
};

/** Save the title and text (and the Published switch) of a page: new "last updated" and a new saved version (the newest 10 are kept). */
export async function savePolicy(_p: ActionState, fd: FormData): Promise<ActionState> {
  const admin = await requirePerm("content.manage");
  const id = String(fd.get("id") ?? "");
  try {
    const page = savePolicyContent(id, { title: String(fd.get("title") ?? ""), body: String(fd.get("body") ?? ""), published: fd.get("published") === "on" }, admin.email, Number(fd.get("version")));
    await audit(admin, "policy_save", "policy", id, { slug: page.slug, published: page.published });
    done(id);
    return { ok: "Saved. The page shows today's date as last updated." };
  } catch (e) {
    return fail(e);
  }
}

/** The Published switch on the list. An unpublished page is a 404 and leaves the footer, the menu, the index and the sitemap. */
export async function togglePublished(_p: ActionState, fd: FormData): Promise<ActionState> {
  const admin = await requirePerm("content.manage");
  const id = String(fd.get("id") ?? "");
  const page = getPolicyById(id);
  if (!page) return { error: "Page not found." };
  const to = fd.get("to") === "1";
  setPublished(id, to);
  await audit(admin, "policy_publish", "policy", id, { slug: page.slug, published: to });
  done(id);
  return { ok: to ? "Published." : "Hidden from the site." };
}

/** Built-in pages only: back to the default draft text (the old text stays in the saved versions). */
export async function resetPolicy(_p: ActionState, fd: FormData): Promise<ActionState> {
  const admin = await requirePerm("content.manage");
  const id = String(fd.get("id") ?? "");
  try {
    const page = resetToDefault(id, admin.email);
    await audit(admin, "policy_reset", "policy", id, { slug: page.slug });
    done(id);
    return { ok: "Reset to the default text. The earlier text is in the saved versions." };
  } catch (e) {
    return fail(e);
  }
}

export async function restorePolicyVersion(_p: ActionState, fd: FormData): Promise<ActionState> {
  const admin = await requirePerm("content.manage");
  const id = String(fd.get("id") ?? "");
  try {
    const page = restoreVersion(id, String(fd.get("versionId") ?? ""), admin.email);
    await audit(admin, "policy_restore", "policy", id, { slug: page.slug, version: String(fd.get("versionId") ?? "").slice(0, 8) });
    done(id);
    return { ok: "Restored. It is saved as the newest version." };
  } catch (e) {
    return fail(e);
  }
}

/** "Mark as reviewed": takes the yellow DRAFT badge off (only the admin ever sees it). */
export async function markPolicyReviewed(_p: ActionState, fd: FormData): Promise<ActionState> {
  const admin = await requirePerm("content.manage");
  const id = String(fd.get("id") ?? "");
  const page = getPolicyById(id);
  if (!page) return { error: "Page not found." };
  markReviewed(id);
  await audit(admin, "policy_review", "policy", id, { slug: page.slug });
  done(id);
  return { ok: "Marked as reviewed." };
}

/** A custom page (title, address, text, published). It joins the footer group and the menu when published. */
export async function createPolicy(_p: ActionState, fd: FormData): Promise<ActionState> {
  const admin = await requirePerm("content.manage");
  let id = "";
  try {
    const page = createCustomPage({ title: String(fd.get("title") ?? ""), slug: String(fd.get("slug") ?? ""), body: String(fd.get("body") ?? ""), published: fd.get("published") === "on" }, admin.email);
    id = page.id;
    await audit(admin, "policy_create", "policy", id, { slug: page.slug });
    done(id);
  } catch (e) {
    return fail(e);
  }
  redirect(`/admin/policies/${id}`);
}

export async function setMessageReadAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  await requirePerm("content.manage");
  setMessageRead(String(fd.get("id") ?? ""), fd.get("read") === "1");
  revalidatePath("/admin/policies/messages");
  revalidatePath("/admin", "layout");
  return { ok: "Updated." };
}
