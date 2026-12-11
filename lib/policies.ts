import "server-only";
import crypto from "node:crypto";
import { getEngine } from "./db";
import { deliveryFee } from "./delivery";
import { POLICY_DEFAULTS, BUILTIN_SLUGS } from "@/config/policy-defaults";
import { DEFAULT_STORE } from "@/config/content";
import { isSafeSlug, placeholdersUsed, PLACEHOLDERS, stripHtml, type PlaceholderKey, type PlaceholderValues } from "./policy-text";

export type PolicyPage = {
  id: string;
  slug: string;
  title: string;
  body: string;
  builtin: boolean;
  published: boolean;
  draftReview: boolean;
  sort: number;
  version: number;
  createdAt: string;
  updatedAt: string;
};
export type PolicyVersion = { id: string; title: string; body: string; savedBy: string; note: string; createdAt: string };

export const MAX_VERSIONS = 10;
/** Slugs a custom page cannot take (built-in pages and the words of the /policies routes). */
const RESERVED = new Set([...BUILTIN_SLUGS, "policies", "new", "messages"]);

type Row = Record<string, unknown>;
const sql = () => getEngine().sqlite;
const toPage = (r: Row): PolicyPage => ({
  id: String(r.id), slug: String(r.slug), title: String(r.title), body: String(r.body), builtin: !!r.builtin, published: !!r.published, draftReview: !!r.draft_review,
  sort: Number(r.sort), version: Number(r.version), createdAt: String(r.created_at), updatedAt: String(r.updated_at),
});

/** The page's public address: /contact for the contact page, /policies/<slug> for the others. */
export const policyHref = (slug: string) => (slug === "contact" ? "/contact" : `/policies/${slug}`);

// ---------------------------------------------------------------- business details (settings key "business")
export type Business = {
  business_name: string; business_address: string; contact_email: string; contact_phone: string; whatsapp: string; business_hours: string;
  delivery_time: string; delivery_areas: string; delivery_attempts: string; lbp_rate: string; return_window: string; refund_method: string;
};
export const BUSINESS_FIELDS: { key: keyof Business; label: string; hint?: string; long?: boolean }[] = [
  { key: "business_name", label: "Business name" },
  { key: "business_address", label: "Business address", hint: "Street, city. Leave empty if you do not want it shown.", long: true },
  { key: "contact_email", label: "Contact email" },
  { key: "contact_phone", label: "Contact phone" },
  { key: "whatsapp", label: "WhatsApp number", hint: "Digits with country code, no +." },
  { key: "business_hours", label: "Opening hours", hint: "For example: Mon to Sat, 9:00 to 18:00." },
  { key: "delivery_time", label: "Estimated delivery time", hint: "For example: 1 to 3 working days." },
  { key: "delivery_areas", label: "Delivery areas", hint: "For example: all of Lebanon.", long: true },
  { key: "delivery_attempts", label: "Delivery attempts", hint: "A number, for example 2." },
  { key: "lbp_rate", label: "LBP rate for cash payments", hint: "For example: 1 USD = 89,500 LBP." },
  { key: "return_window", label: "Return window", hint: "For example: 48 hours." },
  { key: "refund_method", label: "Refund method", hint: "For example: cash or a bank transfer." },
];

export function getBusinessSetting(): { values: Business; version: number } {
  const row = sql().prepare("SELECT value, version FROM settings WHERE key = 'business'").get() as { value: string; version: number } | undefined;
  let saved: Partial<Record<keyof Business, unknown>> = {};
  try {
    saved = row ? JSON.parse(row.value) : {};
  } catch {
    saved = {};
  }
  const values = Object.fromEntries(BUSINESS_FIELDS.map((f) => [f.key, typeof saved[f.key] === "string" ? String(saved[f.key]).trim() : ""])) as Business;
  return { values, version: row?.version ?? 0 };
}

function storeSetting(): { name: string; email: string; phone: string; whatsapp: string } {
  const row = sql().prepare("SELECT value FROM settings WHERE key = 'store'").get() as { value: string } | undefined;
  let s: Partial<typeof DEFAULT_STORE> = {};
  try {
    s = row ? JSON.parse(row.value) : {};
  } catch {
    s = {};
  }
  const d = { ...DEFAULT_STORE, ...s };
  return { name: d.name, email: d.email, phone: d.phone, whatsapp: d.whatsapp };
}

/** What every {placeholder} is today. Nothing is guessed: the business details first, then what the store settings already hold, else empty. */
export function placeholderValues(lastUpdated?: string): PlaceholderValues {
  const b = getBusinessSetting().values;
  const s = storeSetting();
  const fee = deliveryFee();
  return {
    business_name: b.business_name || s.name,
    business_address: b.business_address,
    contact_email: b.contact_email || s.email,
    contact_phone: b.contact_phone || s.phone,
    whatsapp: b.whatsapp || s.whatsapp,
    business_hours: b.business_hours,
    delivery_fee: `$${Number.isInteger(fee) ? fee : fee.toFixed(2)}`,
    delivery_time: b.delivery_time,
    delivery_areas: b.delivery_areas,
    delivery_attempts: b.delivery_attempts,
    lbp_rate: b.lbp_rate,
    return_window: b.return_window,
    refund_method: b.refund_method,
    last_updated: lastUpdated ? fmtDate(lastUpdated) : "",
  };
}

export const fmtDate = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { timeZone: "Asia/Beirut", day: "numeric", month: "long", year: "numeric" });

/** The labels of the business details that a PUBLISHED page uses but nobody has filled in (the admin banner "Fill in your business details"). */
export function missingBusinessDetails(): { key: PlaceholderKey; label: string; pages: string[] }[] {
  const values = placeholderValues("now");
  const out = new Map<PlaceholderKey, { key: PlaceholderKey; label: string; pages: string[] }>();
  for (const p of listPolicies().filter((x) => x.published)) {
    for (const k of placeholdersUsed(p.body)) {
      if (String(values[k] ?? "").trim()) continue;
      const label = PLACEHOLDERS.find((x) => x.key === k)!.label;
      const e = out.get(k) ?? { key: k, label, pages: [] };
      e.pages.push(p.title);
      out.set(k, e);
    }
  }
  return [...out.values()];
}

// ---------------------------------------------------------------- pages
export function listPolicies(): PolicyPage[] {
  return (sql().prepare("SELECT * FROM policy_pages ORDER BY builtin DESC, sort ASC, created_at ASC").all() as Row[]).map(toPage);
}
export const getPolicyBySlug = (slug: string): PolicyPage | null => {
  const r = sql().prepare("SELECT * FROM policy_pages WHERE slug = ?").get(slug) as Row | undefined;
  return r ? toPage(r) : null;
};
export const getPolicyById = (id: string): PolicyPage | null => {
  const r = sql().prepare("SELECT * FROM policy_pages WHERE id = ?").get(id) as Row | undefined;
  return r ? toPage(r) : null;
};
export const listPublishedPolicies = () => listPolicies().filter((p) => p.published);

/** The footer and side-menu group: every published page, built-ins first (in their usual order), then custom pages. */
export function policyLinks(): { slug: string; title: string; href: string }[] {
  try {
    return listPublishedPolicies().map((p) => ({ slug: p.slug, title: p.title, href: policyHref(p.slug) }));
  } catch {
    return []; // no database (build, tests without one): no group
  }
}

function pushVersion(pageId: string, title: string, body: string, savedBy: string, note = "") {
  sql().prepare("INSERT INTO policy_versions (id, page_id, title, body, saved_by, note) VALUES (?, ?, ?, ?, ?, ?)").run(crypto.randomUUID(), pageId, title, body, savedBy, note);
  // keep the newest MAX_VERSIONS
  sql()
    .prepare("DELETE FROM policy_versions WHERE page_id = ? AND id NOT IN (SELECT id FROM policy_versions WHERE page_id = ? ORDER BY created_at DESC, rowid DESC LIMIT ?)")
    .run(pageId, pageId, MAX_VERSIONS);
}

export function listVersions(pageId: string): PolicyVersion[] {
  return (sql().prepare("SELECT * FROM policy_versions WHERE page_id = ? ORDER BY created_at DESC, rowid DESC").all(pageId) as Row[]).map((r) => ({
    id: String(r.id), title: String(r.title), body: String(r.body), savedBy: String(r.saved_by), note: String(r.note), createdAt: String(r.created_at),
  }));
}

export const cleanBody = (body: string) => stripHtml(body).replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();

/** Save the text of a page: new "last updated", a version snapshot, and a version bump. Refuses a stale form (expectedVersion). */
export function savePolicyContent(id: string, input: { title: string; body: string; published?: boolean }, actor: string, expectedVersion?: number, note = ""): PolicyPage {
  return getEngine().tx(() => {
    const cur = getPolicyById(id);
    if (!cur) throw new Error("Page not found.");
    if (expectedVersion !== undefined && expectedVersion !== cur.version) throw new Error("This page was changed somewhere else. Reload it and try again.");
    const title = stripHtml(input.title).replace(/\s+/g, " ").trim().slice(0, 120);
    const body = cleanBody(input.body).slice(0, 60_000);
    if (!title) throw new Error("The title cannot be empty.");
    if (!body) throw new Error("The page text cannot be empty.");
    const now = new Date().toISOString();
    sql()
      .prepare("UPDATE policy_pages SET title = ?, body = ?, published = ?, updated_at = ?, version = version + 1 WHERE id = ?")
      .run(title, body, (input.published ?? cur.published) ? 1 : 0, now, id);
    pushVersion(id, title, body, actor, note);
    return getPolicyById(id)!;
  });
}

export function setPublished(id: string, published: boolean): PolicyPage | null {
  sql().prepare("UPDATE policy_pages SET published = ?, version = version + 1 WHERE id = ?").run(published ? 1 : 0, id);
  return getPolicyById(id);
}
export const markReviewed = (id: string) => void sql().prepare("UPDATE policy_pages SET draft_review = 0 WHERE id = ?").run(id);

/** Put a built-in page back to its default text (a new saved version, flagged as a draft again). */
export function resetToDefault(id: string, actor: string): PolicyPage {
  const cur = getPolicyById(id);
  const def = cur && POLICY_DEFAULTS.find((d) => d.slug === cur.slug);
  if (!cur || !def) throw new Error("Only the built-in pages have a default.");
  const saved = savePolicyContent(id, { title: def.title, body: def.body }, actor, undefined, "Reset to default");
  sql().prepare("UPDATE policy_pages SET draft_review = 1 WHERE id = ?").run(id);
  return { ...saved, draftReview: true };
}

export function restoreVersion(pageId: string, versionId: string, actor: string): PolicyPage {
  const v = sql().prepare("SELECT title, body FROM policy_versions WHERE id = ? AND page_id = ?").get(versionId, pageId) as { title: string; body: string } | undefined;
  if (!v) throw new Error("Version not found.");
  return savePolicyContent(pageId, { title: v.title, body: v.body }, actor, undefined, "Restored an earlier version");
}

export function createCustomPage(input: { title: string; slug: string; body: string; published: boolean }, actor: string): PolicyPage {
  const title = stripHtml(input.title).replace(/\s+/g, " ").trim().slice(0, 120);
  const slug = input.slug.trim().toLowerCase();
  if (!title) throw new Error("Give the page a title.");
  if (!isSafeSlug(slug)) throw new Error("The address can only use lowercase letters, numbers and dashes (for example: gift-cards).");
  if (RESERVED.has(slug)) throw new Error("That address is taken by a built-in page. Choose another.");
  if (getPolicyBySlug(slug)) throw new Error("A page with that address already exists.");
  const body = cleanBody(input.body);
  if (!body) throw new Error("The page text cannot be empty.");
  const id = crypto.randomUUID();
  const sort = ((sql().prepare("SELECT COALESCE(MAX(sort), 0) m FROM policy_pages").get() as { m: number }).m ?? 0) + 1;
  sql().prepare("INSERT INTO policy_pages (id, slug, title, body, builtin, published, draft_review, sort) VALUES (?, ?, ?, ?, 0, ?, 0, ?)").run(id, slug, title, body, input.published ? 1 : 0, sort);
  pushVersion(id, title, body, actor, "Created");
  return getPolicyById(id)!;
}

/**
 * Seed the default pages: a page is inserted ONLY when its slug does not exist, so a later deploy never touches an edit. A shipping/returns/privacy/terms text
 * the team had already written in the old Settings > Policy pages box is kept as that page (and not marked as a draft). Returns how many pages were inserted.
 */
export function ensureDefaultPolicies(): number {
  const db = sql();
  let legacy: Record<string, string> = {};
  try {
    const r = db.prepare("SELECT value FROM settings WHERE key = 'policies'").get() as { value: string } | undefined;
    legacy = r ? JSON.parse(r.value) : {};
  } catch {
    legacy = {};
  }
  let added = 0;
  POLICY_DEFAULTS.forEach((d, i) => {
    if (db.prepare("SELECT 1 FROM policy_pages WHERE slug = ?").get(d.slug)) return;
    const own = typeof legacy[d.slug] === "string" ? legacy[d.slug].trim() : "";
    const id = crypto.randomUUID();
    const body = own ? cleanBody(own) : d.body.trim();
    db.prepare("INSERT INTO policy_pages (id, slug, title, body, builtin, published, draft_review, sort) VALUES (?, ?, ?, ?, 1, 1, ?, ?)").run(id, d.slug, d.title, body, own ? 0 : 1, i);
    pushVersion(id, d.title, body, "system", own ? "Moved from Settings" : "Default draft");
    added++;
  });
  return added;
}

// ---------------------------------------------------------------- contact messages
export type ContactMessage = { id: string; name: string; phone: string; message: string; isRead: boolean; createdAt: string };
export function saveContactMessage(m: { name: string; phone: string; message: string }) {
  sql().prepare("INSERT INTO contact_messages (id, name, phone, message) VALUES (?, ?, ?, ?)").run(crypto.randomUUID(), m.name, m.phone, m.message);
}
export const listMessages = (): ContactMessage[] =>
  (sql().prepare("SELECT * FROM contact_messages ORDER BY created_at DESC LIMIT 500").all() as Row[]).map((r) => ({ id: String(r.id), name: String(r.name), phone: String(r.phone), message: String(r.message), isRead: !!r.is_read, createdAt: String(r.created_at) }));
export const setMessageRead = (id: string, read: boolean) => void sql().prepare("UPDATE contact_messages SET is_read = ? WHERE id = ?").run(read ? 1 : 0, id);
export const unreadMessages = (): number => (sql().prepare("SELECT COUNT(*) n FROM contact_messages WHERE is_read = 0").get() as { n: number }).n;
