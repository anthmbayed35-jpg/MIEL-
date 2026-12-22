"use server";

import { revalidatePath } from "next/cache";
import { audit } from "@/lib/audit";
import { requirePerm } from "@/lib/auth";
import { runBackup } from "@/lib/backup";
import { seedBase } from "@/lib/seed";
import { getDb, must, type Row } from "@/lib/db";
import { saveVersioned } from "@/lib/versioned";
import { TRUST_MAX_LEN } from "@/lib/trust-line";
import { BUSINESS_FIELDS } from "@/lib/policies";
import { PLACEHOLDERS, UPDATE_KEYS, UPDATE_LABEL, UPDATE_MAX_LEN } from "@/lib/whatsapp-updates";
import { deletePrintLogo, getPrintBranding, savePrintLogo } from "@/lib/print-branding";
import { orFail } from "@/lib/version";
import { isMotionLevel } from "@/lib/motion-level";
import type { ActionState } from "@/components/admin/ActionForm";

export async function seedStoreAction(): Promise<ActionState> {
  const admin = await requirePerm("settings.write");
  const { created } = await seedBase();
  await audit(admin, "seed_store", "store", "", { created });
  revalidatePath("/", "layout");
  return { ok: created ? `Added ${created} product(s) from the config.` : "Everything from the config is already in the database." };
}

/** Take a backup right now (owner only). */
export async function backupNow(): Promise<ActionState> {
  const admin = await requirePerm("backup.download");
  try {
    const r = await runBackup();
    await audit(admin, "backup_created", "backup", r.file, { offsite: r.offsite });
    revalidatePath("/admin/settings");
    return { ok: `Backup saved: ${r.file}${r.offsite ? " (and copied off-site)" : ""}.` };
  } catch (e) {
    return { error: `Backup failed: ${(e as Error).message}` };
  }
}

/** Saves a setting only if it is still the version the form was opened on (see lib/versioned.ts). */
function putSetting(key: string, value: unknown, fd: FormData) {
  saveVersioned("settings", key, value, fd);
  revalidatePath("/admin/settings"); // the open form must pick up the new version, or the next save from this tab would look stale
}

export async function saveStore(_p: ActionState, fd: FormData): Promise<ActionState> {
  return orFail(() => saveStoreImpl(_p, fd));
}

async function saveStoreImpl(_p: ActionState, fd: FormData): Promise<ActionState> {
  const admin = await requirePerm("settings.write");
  const whatsapp = String(fd.get("whatsapp") ?? "").replace(/\D/g, "");
  if (whatsapp && (whatsapp.length < 8 || whatsapp.length > 15)) return { error: "WhatsApp number: digits only with country code, e.g. 96170123456." };
  const prev = (must(await getDb().from("settings").select("*").eq("key", "store")) as Row[])[0]?.value ?? {};
  putSetting("store", {
    ...prev,
    name: String(fd.get("name") ?? "").trim() || "MIEL+",
    email: String(fd.get("email") ?? "").trim(), phone: String(fd.get("phone") ?? "").trim(), whatsapp,
    instagram_handle: String(fd.get("instagram_handle") ?? "").trim(), instagram_url: String(fd.get("instagram_url") ?? "").trim(),
    currency: "USD", timezone: "Asia/Beirut", cod_enabled: fd.get("cod_enabled") === "on", free_delivery_note: String(fd.get("free_delivery_note") ?? "").trim(),
  }, fd);
  await audit(admin, "settings_store", "settings", "store", { whatsapp: !!whatsapp, cod: fd.get("cod_enabled") === "on" });
  revalidatePath("/", "layout");
  return { ok: "Store settings saved." };
}

export async function saveNotifications(_p: ActionState, fd: FormData): Promise<ActionState> {
  return orFail(() => saveNotificationsImpl(_p, fd));
}

async function saveNotificationsImpl(_p: ActionState, fd: FormData): Promise<ActionState> {
  const admin = await requirePerm("settings.write");
  putSetting("notifications", {
    email: String(fd.get("email") ?? "").trim(), whatsapp_number: String(fd.get("whatsapp_number") ?? "").replace(/\D/g, ""),
    email_on_new_order: fd.get("email_on_new_order") === "on", whatsapp_on_new_order: fd.get("whatsapp_on_new_order") === "on",
  }, fd);
  await audit(admin, "settings_notifications", "settings", "notifications");
  return { ok: "Notification preferences saved." };
}

export async function saveSecurity(_p: ActionState, fd: FormData): Promise<ActionState> {
  return orFail(() => saveSecurityImpl(_p, fd));
}

async function saveSecurityImpl(_p: ActionState, fd: FormData): Promise<ActionState> {
  const admin = await requirePerm("settings.write");
  const require2fa = fd.get("require_2fa") === "on";
  putSetting("security", { require_2fa: require2fa }, fd);
  await audit(admin, "settings_security", "settings", "security", { require_2fa: require2fa });
  return { ok: require2fa ? "Two-factor authentication is now required for everyone." : "Two-factor authentication is optional again." };
}

/** The logo and tagline printed at the top of the invoice and packing slip (owner only). A new file replaces the old one; "use the MIEL+ logo" goes back to the default. */
export async function savePrintBranding(_p: ActionState, fd: FormData): Promise<ActionState> {
  return orFail(() => savePrintBrandingImpl(_p, fd));
}

async function savePrintBrandingImpl(_p: ActionState, fd: FormData): Promise<ActionState> {
  const admin = await requirePerm("settings.write");
  const cur = getPrintBranding();
  const tagline = String(fd.get("tagline") ?? "").trim().slice(0, 80);
  const file = fd.get("logo");
  let logo = cur.custom ? cur.logo.replace(/^\/uploads\//, "") : "";
  const oldUrl = cur.custom ? cur.logo : "";
  if (fd.get("reset_logo") === "on") logo = "";
  if (file instanceof File && file.size > 0) {
    try {
      logo = await savePrintLogo(file);
    } catch (e) {
      return { error: (e as Error).message };
    }
  }
  putSetting("print_branding", { logo, tagline }, fd);
  if (oldUrl && oldUrl !== `/uploads/${logo}`) deletePrintLogo(oldUrl);
  await audit(admin, "settings_print_branding", "settings", "print_branding", { customLogo: !!logo, tagline: !!tagline });
  return { ok: "Printed document branding saved." };
}

/** How much the storefront moves (owner only): full, subtle or off. Live on the next page load, no deploy. */
export async function saveAnimations(_p: ActionState, fd: FormData): Promise<ActionState> {
  return orFail(() => saveAnimationsImpl(_p, fd));
}

async function saveAnimationsImpl(_p: ActionState, fd: FormData): Promise<ActionState> {
  const admin = await requirePerm("settings.write");
  const level = fd.get("level");
  if (!isMotionLevel(level)) return { error: "Choose Full, Subtle or Off." };
  putSetting("animations", { level }, fd);
  await audit(admin, "settings_animations", "settings", "animations", { level });
  revalidatePath("/", "layout");
  return { ok: "Animations saved." };
}

/** The three phrases of the trust line under ADD TO CART (owner only). Stored in sentence case, exactly as typed; "default" goes back to the wording in config/copy.ts. */
export async function saveTrustLine(_p: ActionState, fd: FormData): Promise<ActionState> {
  return orFail(() => saveTrustLineImpl(_p, fd));
}

async function saveTrustLineImpl(_p: ActionState, fd: FormData): Promise<ActionState> {
  const admin = await requirePerm("settings.write");
  if (fd.get("reset_trust") === "on") {
    putSetting("product_page", { trust: null }, fd);
    await audit(admin, "settings_trust_line", "settings", "product_page", { reset: true });
    revalidatePath("/", "layout");
    return { ok: "Trust line reset to the default wording." };
  }
  const items = [1, 2, 3].map((i) => String(fd.get(`trust${i}`) ?? "").replace(/\s+/g, " ").trim());
  for (const [i, t] of items.entries()) {
    if (!t) return { error: `Phrase ${i + 1} is empty.` };
    if (t.length > TRUST_MAX_LEN) return { error: `Phrase ${i + 1} is too long (${TRUST_MAX_LEN} characters at most).` };
    if (/[A-Z]/.test(t) && t === t.toUpperCase()) return { error: `Phrase ${i + 1}: write it in sentence case, not all capitals.` };
  }
  putSetting("product_page", { trust: items }, fd);
  await audit(admin, "settings_trust_line", "settings", "product_page", { trust: items });
  revalidatePath("/", "layout"); // every product page shows it
  return { ok: "Trust line saved." };
}

/** The WhatsApp update templates (owner only): per status, with {first_name}, {order_number} and {tracking_link}. A blank template goes back to the default wording. Nothing is sent automatically. */
export async function saveWhatsappUpdates(_p: ActionState, fd: FormData): Promise<ActionState> {
  return orFail(() => saveWhatsappUpdatesImpl(_p, fd));
}

async function saveWhatsappUpdatesImpl(_p: ActionState, fd: FormData): Promise<ActionState> {
  const admin = await requirePerm("settings.write");
  const value: Record<string, string> = {};
  for (const k of UPDATE_KEYS) {
    const t = String(fd.get(k) ?? "").replace(/\r\n/g, "\n").trim();
    if (t.length > UPDATE_MAX_LEN) return { error: `${UPDATE_LABEL[k]}: too long (${UPDATE_MAX_LEN} characters at most).` };
    const unknown = (t.match(/\{[^}]*\}/g) ?? []).filter((p) => !(PLACEHOLDERS as readonly string[]).includes(p));
    if (unknown.length) return { error: `${UPDATE_LABEL[k]}: unknown placeholder ${unknown[0]}. Use ${PLACEHOLDERS.join(", ")}.` };
    if (t) value[k] = t;
  }
  putSetting("whatsapp_updates", value, fd);
  await audit(admin, "settings_whatsapp_updates", "settings", "whatsapp_updates", { custom: Object.keys(value) });
  return { ok: "WhatsApp update messages saved." };
}

/** The business details that fill the {placeholders} of the policy pages (owner only). Unknown values stay empty: nothing is guessed. */
export async function saveBusinessDetails(_p: ActionState, fd: FormData): Promise<ActionState> {
  return orFail(() => saveBusinessDetailsImpl(_p, fd));
}

async function saveBusinessDetailsImpl(_p: ActionState, fd: FormData): Promise<ActionState> {
  const admin = await requirePerm("settings.write");
  const value: Record<string, string> = {};
  for (const f of BUSINESS_FIELDS) value[f.key] = String(fd.get(f.key) ?? "").replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim().slice(0, 300);
  if (value.whatsapp) {
    value.whatsapp = value.whatsapp.replace(/\D/g, "");
    if (value.whatsapp.length < 8 || value.whatsapp.length > 15) return { error: "WhatsApp number: digits only with country code, for example 96170123456." };
  }
  if (value.contact_email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.contact_email)) return { error: "That email address does not look right." };
  putSetting("business", value, fd);
  await audit(admin, "settings_business", "settings", "business", { filled: Object.entries(value).filter(([, v]) => v).map(([k]) => k) });
  revalidatePath("/", "layout");
  return { ok: "Business details saved. The policy pages are updated." };
}
