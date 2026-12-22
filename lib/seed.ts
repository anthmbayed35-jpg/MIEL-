import { products as configProducts } from "@/config/products";
import {
  DEFAULT_ANNOUNCEMENT, DEFAULT_FAQ, DEFAULT_HERO, DEFAULT_NOTIFICATIONS, DEFAULT_POLICIES, DEFAULT_STORE, DEFAULT_TRACKING, DEFAULT_ZONES,
} from "@/config/content";
import { SACHETS_PER_POUCH } from "@/config/site";
import { MAIN_SLIDE_ID, mainSlide, MAX_SLIDES } from "@/config/hero-slides";
import { getEngine } from "./db/core";
import { ensureDefaultPolicies } from "./policies";

// No "server-only" here on purpose: instrumentation.ts runs this at first boot (it only reads the config files).
const getDb = () => getEngine() as unknown as { from(t: string): any };
const must = (r: { data: any; error: { message: string } | null }): any => {
  if (r.error) throw new Error(r.error.message);
  return r.data;
};

/**
 * Seed the store from the config files. Idempotent: existing products (by slug) are left alone.
 * config/products.ts stays the seed source; after seeding, edit products in the admin.
 */
export async function seedBase() {
  const db = getDb();
  let created = 0;
  const existing = (must(await db.from("products").select("slug")) as { slug: string }[]).map((p) => p.slug);

  for (const [i, p] of configProducts.entries()) {
    if (existing.includes(p.slug)) continue;
    const weight = Number(p.chips.find((c) => /g each/i.test(c))?.match(/[\d.]+/)?.[0]) || null;
    const prod = must(
      await db.from("products").insert({
        slug: p.slug, kind: "single", name: p.name, descriptor: p.descriptor, flavor: p.flavor, description: p.description,
        spec: p.spec, price: p.price, compare_at_price: null, sachet_count: SACHETS_PER_POUCH, sachet_weight_g: weight,
        glow: p.glow, chips: p.chips, compare_spec: p.compareSpec, facts: p.facts, ingredients: p.ingredients,
        allergens: p.allergens, warning: p.warning, how_to: p.howTo, why: p.why, faqs: p.faqs,
        seo_title: null, seo_description: null, og_image: p.ogImage ?? null, status: "active", sort: i,
        updated_at: new Date().toISOString(),
      }).select().single(),
    );
    if (p.images.length)
      must(await db.from("product_images").insert(p.images.map((im, n) => ({ product_id: prod.id, kind: im.kind, src: im.src, alt: im.alt, label: im.label, sort: n }))));
    must(await db.from("inventory_items").insert({ product_id: prod.id, sku: `MIEL-${p.slug.toUpperCase()}-${SACHETS_PER_POUCH}`, on_hand: 0, low_stock_threshold: 10 }));
    created++;
  }

  const zones = must(await db.from("shipping_zones").select("id").limit(1));
  if (!zones.length) must(await db.from("shipping_zones").insert(DEFAULT_ZONES.map((z) => ({ ...z, active: true }))));

  const put = async (table: "pages_content" | "settings", key: string, value: unknown) => {
    const have = must(await db.from(table).select("key").eq("key", key));
    if (!have.length) must(await db.from(table).insert({ key, value, updated_at: new Date().toISOString() }));
  };
  await put("pages_content", "faq", DEFAULT_FAQ);
  await put("pages_content", "announcement", DEFAULT_ANNOUNCEMENT);
  await put("pages_content", "hero", DEFAULT_HERO);
  await put("pages_content", "testimonials", []);
  await put("settings", "store", DEFAULT_STORE);
  await put("settings", "tracking", DEFAULT_TRACKING);
  await put("settings", "notifications", DEFAULT_NOTIFICATIONS);
  await put("settings", "policies", DEFAULT_POLICIES);
  await syncConfigImages();
  return { created };
}

/** The flavour glow colours these products had before they were retuned (only an untouched old value is replaced). */
const OLD_GLOW: Record<string, string> = {
  "red-burn": "rgba(190, 30, 60, 0.45)",
  gold: "rgba(236, 178, 60, 0.4)",
  creatine: "rgba(205, 212, 224, 0.32)",
};

/**
 * Bring an EXISTING database up to date with config/products.ts, once per product: a product that has no photos in the
 * database yet gets the ones listed in the config, and an untouched old glow colour becomes the new one. After that the admin
 * owns them (a photo you delete or reorder never comes back). Recorded in settings key "config_sync". Idempotent; runs at
 * every boot (instrumentation.ts) and after "Sync products from config".
 */
export async function syncConfigImages(): Promise<number> {
  const db = getDb();
  const flag = (must(await db.from("settings").select("*").eq("key", "config_sync")) as { value?: { images?: string[] } }[])[0];
  const done = new Set<string>(flag?.value?.images ?? []);
  let added = 0;
  for (const p of configProducts) {
    const prod = (must(await db.from("products").select("id, glow").eq("slug", p.slug)) as { id: string; glow: string }[])[0];
    if (!prod || done.has(p.slug)) continue;
    if (OLD_GLOW[p.slug] && prod.glow === OLD_GLOW[p.slug] && p.glow !== prod.glow) must(await db.from("products").update({ glow: p.glow }).eq("id", prod.id));
    if (p.images.length && !(must(await db.from("product_images").select("id").eq("product_id", prod.id)) as unknown[]).length) {
      must(await db.from("product_images").insert(p.images.map((im, n) => ({ product_id: prod.id, kind: im.kind, src: im.src, alt: im.alt, label: im.label, sort: n }))));
      added += p.images.length;
    }
    done.add(p.slug);
  }
  must(await db.from("settings").upsert({ key: "config_sync", value: { images: [...done] } }, { onConflict: "key" }));
  return added + (await syncCartonPackaging()).length + (await syncCardImages()).length + (await syncHeroSlideshow()).length + (await syncHeroMain()).length + (await syncProductNames()).length + (await syncValueLabels()).length + (await syncRealHoney()).length + ensureDefaultPolicies();
}

/**
 * The three product names (ENDURANCE HONEY, ENERGY HONEY, STRENGTH HONEY) replace the old taglines. Every old DEFAULT wording a database can still hold,
 * per product: the claims-on tagline, the COPY_CLAIMS=off fallback and, for GOLD, the short form the user listed. A value is replaced only when it equals
 * one of these EXACTLY, so anything edited in the admin is never touched.
 */
const NAME_MAP: Record<string, { name: string; to: string; old: string[]; seoTitles: string[] }> = {
  "red-burn": { name: "RED BURN", to: "ENDURANCE HONEY", old: ["HONEY FOR ENDURANCE", "HONEY FOR DISTANCE"], seoTitles: ["RED BURN | HONEY FOR ENDURANCE", "RED BURN | HONEY FOR DISTANCE"] },
  gold: { name: "GOLD", to: "ENERGY HONEY", old: ["HONEY FOR ENERGY AND FOCUS", "ENERGY AND FOCUS", "HONEY FOR THE WORK"], seoTitles: ["GOLD | HONEY FOR ENERGY AND FOCUS", "GOLD | HONEY FOR THE WORK"] },
  creatine: { name: "CREATINE", to: "STRENGTH HONEY", old: ["HONEY FOR STRENGTH", "CREATINE NO SCOOP"], seoTitles: ["CREATINE | HONEY FOR STRENGTH", "CREATINE | CREATINE NO SCOOP"] },
};

/**
 * The product names, once (settings key "config_sync_names"): (1) in the saved hero slideshow, the second headline line of a slide that still holds the
 * old default text ("RED BURN" + "HONEY FOR ENDURANCE" or the fallback "HONEY FOR DISTANCE", and the same for GOLD and CREATINE) becomes the new name;
 * the record's version goes up so a form opened before is refused as stale. (2) A product's SEO title that still equals the old default title is replaced.
 * The stored product descriptor (Endurance Honey, Energy Honey, Strength Honey) already had the new names and is never touched. Logs and audits what it
 * changed; returns one line per change.
 */
export async function syncProductNames(): Promise<string[]> {
  const db = getDb();
  const sqlite = getEngine().sqlite;
  const flag = (must(await db.from("settings").select("*").eq("key", "config_sync_names")) as { value?: { done?: boolean } }[])[0];
  if (flag?.value?.done) return [];
  const log: string[] = [];

  const row = sqlite.prepare("SELECT value, version FROM pages_content WHERE key = 'hero_slides'").get() as { value: string; version: number } | undefined;
  if (row) {
    let rec: { slides?: Record<string, any>[] } | null = null;
    try {
      rec = JSON.parse(row.value);
    } catch {
      rec = null;
    }
    let changed = false;
    for (const s of rec?.slides ?? []) {
      const lines = String(s.headline ?? "").split("\n");
      if (lines.length !== 2) continue;
      const m = Object.values(NAME_MAP).find((x) => x.name === lines[0].trim() && x.old.includes(lines[1].trim()));
      if (!m) continue;
      log.push(`slide "${s.name ?? s.id}": headline line 2 "${lines[1].trim()}" -> "${m.to}"`);
      s.headline = `${lines[0]}\n${m.to}`;
      changed = true;
    }
    if (changed && rec) {
      const r = sqlite.prepare("UPDATE pages_content SET value = ?, updated_at = ?, version = version + 1 WHERE key = 'hero_slides' AND version = ?").run(JSON.stringify(rec), new Date().toISOString(), row.version);
      if (!r.changes) return []; // changed under us: try again at the next start
    }
  }

  for (const [slug, m] of Object.entries(NAME_MAP)) {
    const p = sqlite.prepare("SELECT id, seo_title FROM products WHERE slug = ?").get(slug) as { id: string; seo_title: string | null } | undefined;
    if (!p?.seo_title || !m.seoTitles.includes(p.seo_title.trim())) continue;
    sqlite.prepare("UPDATE products SET seo_title = ?, version = version + 1, updated_at = ? WHERE id = ?").run(`${m.name} | ${m.to}`, new Date().toISOString(), p.id);
    log.push(`${slug}: SEO title "${p.seo_title}" -> "${m.name} | ${m.to}"`);
  }

  must(await db.from("settings").upsert({ key: "config_sync_names", value: { done: true, changes: log } }, { onConflict: "key" }));
  if (log.length) {
    must(await db.from("audit_log").insert({ actor_id: null, actor_email: "system", action: "product_names_migrate", entity: "content", entity_id: "hero_slides", details: { changes: log } }));
    console.log(`[miel] product names sync: ${log.join(" | ")}`);
  }
  return log;
}

/** The chips and fact values the three products were seeded with in capitals; only a value that equals one of these exactly is replaced. */
const OLD_CHIPS: Record<string, string[][]> = {
  "red-burn": [["12 SACHETS", "22G EACH", "STIM-FREE"], ["12 SACHETS", "22 G EACH", "STIM-FREE"]],
  gold: [["12 SACHETS", "~21G EACH", "150MG CAFFEINE"], ["12 SACHETS", "~21 G EACH", "150 MG CAFFEINE"]],
  creatine: [["12 SACHETS", "20G EACH", "5G CREATINE"], ["12 SACHETS", "20 G EACH", "5 G CREATINE", "STIM-FREE"]],
};
const OLD_FACT_VALUES: Record<string, string> = {
  BEETROOT: "Beetroot", VANILLA: "Vanilla", "STIM-FREE": "Stim-free", "22G": "22 g", "17G": "17 g", "~21G": "~21 g", "150MG": "150 mg", "20G": "20 g", "5G": "5 g",
};

/**
 * The small value text of the product page in sentence case (settings key "config_sync_labels", once): the chips ("12 SACHETS" -> "12 sachets") and the
 * facts table values ("22G" -> "22 g", "STIM-FREE" -> "Stim-free") of the three launch products, only where the stored value still equals the old
 * capitals exactly. The text is STORED in sentence case (no CSS transform). Anything edited in the admin is left alone. Returns one line per change.
 */
export async function syncValueLabels(): Promise<string[]> {
  const db = getDb();
  const sqlite = getEngine().sqlite;
  const flag = (must(await db.from("settings").select("*").eq("key", "config_sync_labels")) as { value?: { done?: boolean } }[])[0];
  if (flag?.value?.done) return [];
  const log: string[] = [];
  for (const p of configProducts) {
    const row = sqlite.prepare("SELECT id, chips, facts FROM products WHERE slug = ?").get(p.slug) as { id: string; chips: string | null; facts: string | null } | undefined;
    if (!row) continue;
    const patch: Record<string, string> = {};
    try {
      const chips = row.chips ? (JSON.parse(row.chips) as string[]) : null;
      if (chips && (OLD_CHIPS[p.slug] ?? []).some((o) => JSON.stringify(o) === JSON.stringify(chips))) {
        patch.chips = JSON.stringify(p.chips);
        log.push(`${p.slug}: chips "${chips.join(" / ")}" -> "${p.chips.join(" / ")}"`);
      }
      const facts = row.facts ? (JSON.parse(row.facts) as { label: string; value: string | null }[]) : null;
      if (facts) {
        const changed: string[] = [];
        const next = facts.map((f) => {
          if (typeof f.value === "string" && OLD_FACT_VALUES[f.value]) {
            changed.push(`${f.label} "${f.value}" -> "${OLD_FACT_VALUES[f.value]}"`);
            return { ...f, value: OLD_FACT_VALUES[f.value] };
          }
          return f;
        });
        if (changed.length) {
          patch.facts = JSON.stringify(next);
          log.push(`${p.slug}: facts ${changed.join(", ")}`);
        }
      }
    } catch {
      continue; // unreadable JSON: leave the row alone
    }
    if (Object.keys(patch).length) {
      const sets = Object.keys(patch).map((k) => `${k} = ?`).join(", ");
      sqlite.prepare(`UPDATE products SET ${sets}, version = version + 1, updated_at = ? WHERE id = ?`).run(...Object.values(patch), new Date().toISOString(), row.id);
    }
  }
  must(await db.from("settings").upsert({ key: "config_sync_labels", value: { done: true, changes: log } }, { onConflict: "key" }));
  if (log.length) {
    must(await db.from("audit_log").insert({ actor_id: null, actor_email: "system", action: "value_labels_migrate", entity: "product", entity_id: "labels", details: { changes: log } }));
    console.log(`[miel] value labels sync: ${log.join(" | ")}`);
  }
  return log;
}

const OLD_SLIDE_FILE = /^\/images\/products\/(red-burn|gold|creatine)\/(?:red-burn|gold|creatine)-(?:pouch-hero|flat-lay|sachet-open|ingredients)$/;
const OLD_SLIDE_TEXT: Record<string, string> = {
  "Stim-free pomegranate-and-beet honey. No caffeine. No mixing.": "Stim-free beetroot honey. No caffeine. No mixing.",
};

/**
 * The saved hero slideshow (`pages_content` key `hero_slides`), once (settings key "config_sync_hero"). Saving the slideshow in the admin stores a COPY of the
 * default slides, so the old pouch paths and alt texts stayed in the record after the pouch files were deleted and the slides showed broken pictures.
 * A slide that still points at an old built-in pouch file is a default slide the admin never re-imaged: only its picture fields are replaced (product ->
 * the angled carton cut-out, alt text, second -> the sachets cut-out, the old default tilt, and a background that is still the old default lifestyle
 * picture -> the slideshow background of that flavour). Headline, text, button, position, colours, order and enabled flags are never touched, and a slide
 * with its own uploaded pictures is skipped. The record's version goes up, so a form that was open before is refused as stale. Returns one line per change.
 */
export async function syncHeroSlideshow(): Promise<string[]> {
  const db = getDb();
  const sqlite = getEngine().sqlite;
  const flag = (must(await db.from("settings").select("*").eq("key", "config_sync_hero")) as { value?: { done?: boolean } }[])[0];
  if (flag?.value?.done) return [];
  const row = sqlite.prepare("SELECT value, version FROM pages_content WHERE key = 'hero_slides'").get() as { value: string; version: number } | undefined;
  const log: string[] = [];
  if (row) {
    let rec: { settings?: unknown; slides?: Record<string, any>[] } | null = null;
    try {
      rec = JSON.parse(row.value);
    } catch {
      rec = null;
    }
    let changed = false;
    for (const s of rec?.slides ?? []) {
      const slug = String(s.product ?? "").match(OLD_SLIDE_FILE)?.[1] ?? String(s.second ?? "").match(OLD_SLIDE_FILE)?.[1];
      if (!slug) continue;
      const p = configProducts.find((x) => x.slug === slug);
      const angle = p?.images.find((i) => i.kind === "carton-angle");
      const sachets = p?.images.find((i) => i.kind === "sachets");
      if (!p || !angle) continue;
      const did: string[] = [];
      if (OLD_SLIDE_FILE.test(String(s.product ?? ""))) {
        s.product = angle.src;
        s.productKind = "cutout";
        did.push("product");
        if (!s.productAlt || /pouch|pomegranate/i.test(String(s.productAlt))) {
          s.productAlt = `${p.name} carton, 12 sachets`;
          did.push("alt text");
        }
      }
      if (OLD_SLIDE_FILE.test(String(s.second ?? "")) && sachets) {
        s.second = sachets.src;
        s.secondKind = "cutout";
        did.push("sachets");
      }
      if (s.tilt === (slug === "gold" ? 7 : -8) && s.tilt !== -8) {
        s.tilt = -8;
        did.push("tilt");
      }
      if (s.bg === `/media/lifestyle/${slug}-1-16x9.webp`) {
        s.bg = `/media/slides/slide-${slug}-16x9.webp`;
        did.push("background");
      }
      if (s.bgPhone === `/media/lifestyle/${slug}-1-4x5.webp`) {
        s.bgPhone = `/media/slides/slide-${slug}-4x5.webp`;
        did.push("phone background");
      }
      if (typeof s.text === "string" && OLD_SLIDE_TEXT[s.text]) {
        s.text = OLD_SLIDE_TEXT[s.text];
        did.push("text");
      }
      if (did.length) {
        changed = true;
        log.push(`slide "${s.name ?? s.id}": ${did.join(", ")}`);
      }
      for (const k of ["headline", "text", "pill", "name"]) if (/pouch|pomegranate/i.test(String(s[k] ?? ""))) log.push(`slide "${s.name ?? s.id}": the ${k} still says "${String(s[k]).slice(0, 40)}" (edit it in Admin > Storefront > Hero slideshow)`);
    }
    if (changed && rec) {
      const r = sqlite.prepare("UPDATE pages_content SET value = ?, updated_at = ?, version = version + 1 WHERE key = 'hero_slides' AND version = ?").run(JSON.stringify(rec), new Date().toISOString(), row.version);
      if (!r.changes) return []; // changed under us: try again at the next start
    } else if (!changed) {
      log.length = 0;
    }
  }
  must(await db.from("settings").upsert({ key: "config_sync_hero", value: { done: true, changes: log } }, { onConflict: "key" }));
  if (log.length) {
    must(await db.from("audit_log").insert({ actor_id: null, actor_email: "system", action: "hero_slides_migrate", entity: "content", entity_id: "hero_slides", details: { changes: log } }));
    console.log(`[miel] hero slideshow sync: ${log.join(" | ")}`);
  }
  return log;
}

/**
 * The single hero picture, once (settings key "config_sync_hero_main"). A store that never saved the slideshow gets it from the code defaults and nothing
 * is written. A saved slideshow is a copy that the defaults cannot change, so here the picture slide is put first and every other slide is switched OFF
 * (kept, with all its fields, for the admin to restore). The flag is set either way, so no later deploy or restart touches the record again: whatever the
 * admin does afterwards stays.
 */
export async function syncHeroMain(): Promise<string[]> {
  const db = getDb();
  const sqlite = getEngine().sqlite;
  const flag = (must(await db.from("settings").select("*").eq("key", "config_sync_hero_main")) as { value?: { done?: boolean } }[])[0];
  if (flag?.value?.done) return [];
  const row = sqlite.prepare("SELECT value, version FROM pages_content WHERE key = 'hero_slides'").get() as { value: string; version: number } | undefined;
  const log: string[] = [];
  if (row) {
    let rec: { settings?: unknown; slides?: Record<string, unknown>[] } | null = null;
    try {
      rec = JSON.parse(row.value);
    } catch {
      rec = null;
    }
    if (rec && Array.isArray(rec.slides) && !rec.slides.some((s) => s.id === MAIN_SLIDE_ID)) {
      const off = rec.slides.filter((s) => s.enabled).map((s) => String(s.name ?? s.id));
      rec.slides = [mainSlide(), ...rec.slides.map((s) => ({ ...s, enabled: false }))].slice(0, MAX_SLIDES);
      const r = sqlite.prepare("UPDATE pages_content SET value = ?, updated_at = ?, version = version + 1 WHERE key = 'hero_slides' AND version = ?").run(JSON.stringify(rec), new Date().toISOString(), row.version);
      if (!r.changes) return []; // changed under us: try again at the next start
      log.push("added the single picture slide");
      if (off.length) log.push(`switched off: ${off.join(", ")}`);
    }
  }
  must(await db.from("settings").upsert({ key: "config_sync_hero_main", value: { done: true, changes: log } }, { onConflict: "key" }));
  if (log.length) {
    must(await db.from("audit_log").insert({ actor_id: null, actor_email: "system", action: "hero_slides_migrate", entity: "content", entity_id: "hero_slides", details: { changes: log } }));
    console.log(`[miel] hero slideshow: ${log.join(" | ")}`);
  }
  return log;
}

/** The text the three products were seeded with before the carton packaging: only a value that still equals it exactly is replaced. */
const OLD_TEXT: Record<string, { flavor?: string; description?: string; faq0?: string; flavorFact?: string }> = {
  "red-burn": {
    flavor: "Pomegranate + beet",
    description: "Pomegranate and beet in real honey. Built for the long run, the long ride, the long grind.",
    faq0: "Honey with pomegranate and beet. Full ingredient list in the section above. [PLACEHOLDER]",
    flavorFact: "POMEGRANATE + BEET",
  },
};

/**
 * Carton packaging, once per product (settings key "config_sync_cartons"): the photos the config seeded before (/images/products/<slug>/<slug>-pouch-hero,
 * -flat-lay, -sachet-open, -ingredients) are replaced by the carton photos of config/products.ts, which go first; every other photo (uploaded in the admin) stays,
 * after them. A product with none of the old photos (the admin replaced them all) is not touched. Text is updated only where it still equals the old seeded
 * value (RED BURN: pomegranate removed, ingredients filled only while empty), the "Sachets per pouch" fact label becomes "Sachets per box", and a missing
 * share image is set. Returns what it changed, one line each (also logged at boot).
 */
export async function syncCartonPackaging(): Promise<string[]> {
  const db = getDb();
  const flag = (must(await db.from("settings").select("*").eq("key", "config_sync_cartons")) as { value?: { done?: string[] } }[])[0];
  const done = new Set<string>(flag?.value?.done ?? []);
  const log: string[] = [];
  for (const p of configProducts) {
    if (done.has(p.slug)) continue;
    const prod = (must(await db.from("products").select("*").eq("slug", p.slug)) as Record<string, any>[])[0];
    if (!prod) continue; // not in this database (yet): nothing to do, try again at the next boot
    const old = new RegExp(`^/images/products/${p.slug}/${p.slug}-(pouch-hero|flat-lay|sachet-open|ingredients)$`);
    const rows = (must(await db.from("product_images").select("*").eq("product_id", prod.id).order("sort", { ascending: true })) as { id: string; src: string; sort: number }[]);
    const oldRows = rows.filter((r) => old.test(r.src));
    if (oldRows.length && p.images.length) {
      for (const r of oldRows) must(await db.from("product_images").delete().eq("id", r.id));
      const keep = rows.filter((r) => !old.test(r.src));
      for (const r of keep) must(await db.from("product_images").update({ sort: r.sort + p.images.length }).eq("id", r.id));
      must(await db.from("product_images").insert(p.images.map((im, n) => ({ product_id: prod.id, kind: im.kind, src: im.src, alt: im.alt, label: im.label, sort: n }))));
      log.push(`${p.slug}: ${oldRows.length} pouch photos replaced by ${p.images.length} carton photos${keep.length ? `, ${keep.length} admin photo(s) kept after them` : ""}`);
    }
    const o = OLD_TEXT[p.slug];
    const patch: Record<string, unknown> = {};
    if (o?.flavor && prod.flavor === o.flavor) patch.flavor = p.flavor;
    if (o?.description && prod.description === o.description) patch.description = p.description;
    if (p.slug === "red-burn" && !prod.ingredients && p.ingredients) patch.ingredients = p.ingredients;
    const facts = Array.isArray(prod.facts) ? (prod.facts as { label: string; value: string | null }[]) : null;
    if (facts) {
      const next = facts.map((f) => (f.label === "Sachets per pouch" ? { ...f, label: "Sachets per box" } : o?.flavorFact && f.label === "Flavor" && f.value === o.flavorFact ? { ...f, value: p.facts.find((x) => x.label === "Flavor")?.value ?? f.value } : f));
      if (JSON.stringify(next) !== JSON.stringify(facts)) patch.facts = next;
    }
    const faqs = Array.isArray(prod.faqs) ? (prod.faqs as { q: string; a: string }[]) : null;
    if (faqs && o?.faq0 && faqs[0]?.a === o.faq0) patch.faqs = faqs.map((f, i) => (i === 0 ? { ...f, a: p.faqs[0].a } : f));
    if (p.ogImage && (!prod.og_image || prod.og_image === `/images/og/${p.slug}.png`) && prod.og_image !== p.ogImage) patch.og_image = p.ogImage;
    if (Object.keys(patch).length) {
      must(await db.from("products").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", prod.id));
      log.push(`${p.slug}: updated ${Object.keys(patch).join(", ")}`);
    }
    done.add(p.slug);
  }
  must(await db.from("settings").upsert({ key: "config_sync_cartons", value: { done: [...done] } }, { onConflict: "key" }));
  if (log.length) console.log(`[miel] carton packaging sync: ${log.join(" | ")}`);
  return log;
}

/**
 * "100% real honey" replaces "Real honey" as a claim. EVERY old default wording (the text the storefront config and the seed used to carry) maps to its
 * new wording; a stored value is replaced only when the WHOLE string still equals the old default exactly, so anything the team edited is never touched.
 * Sentences that would have implied the whole sachet is honey were rewritten ("Made with 100% real honey").
 */
export const REAL_HONEY_MAP: Record<string, string> = {
  "REAL HONEY": "100% REAL HONEY",
  "Real honey": "100% real honey",
  "Real honey is the base of every sachet.": "Made with 100% real honey.",
  "Honey fuel in single-serve sachets: real honey, the dose already set, nothing to mix.": "Honey fuel in single-serve sachets: made with 100% real honey, the dose already set, nothing to mix.",
  "Honey fuel for your next session. Real honey sachets with the exact dose and nothing to mix. Rip. Sip. Go. Delivered across Lebanon.": "Honey fuel for your next session. Made with 100% real honey, in sachets with the exact dose and nothing to mix. Rip. Sip. Go. Delivered across Lebanon.",
  "Real honey in a sachet with the dose already set. Nothing to mix. Rip. Sip. Go.": "Made with 100% real honey, in a sachet with the dose already set. Nothing to mix. Rip. Sip. Go.",
  "Performance honey. Real honey sachets with the dose already set and nothing to mix. Delivered across Lebanon.": "Performance honey. Made with 100% real honey, in sachets with the dose already set and nothing to mix. Delivered across Lebanon.",
  "Real honey base": "100% real honey",
  "Smooth vanilla, made with real honey.": "Smooth vanilla, made with 100% real honey.",
  "Made with real honey, 22 g in every sachet.": "Made with 100% real honey. 22 g per sachet.",
  "In real honey.": "Made with 100% real honey.",
  "Beetroot in real honey. Built for the long run, the long ride, the long grind.": "Made with beetroot and 100% real honey. Built for the long run, the long ride, the long grind.",
};

function swapReal(v: unknown, log: string[], where: string): unknown {
  if (typeof v === "string") {
    const n = REAL_HONEY_MAP[v];
    if (n) {
      log.push(`${where}: "${v}" -> "${n}"`);
      return n;
    }
    return v;
  }
  if (Array.isArray(v)) return v.map((x) => swapReal(x, log, where));
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, swapReal(x, log, where)]));
  return v;
}

/**
 * Once (settings key "config_sync_realhoney"): applies REAL_HONEY_MAP to the product text columns (description, SEO title and description, chips, facts,
 * FAQs, benefits, how-to) and to every pages_content and settings record (hero slides, FAQ, announcement, SEO ...), string by string. Logs and audits what it
 * changed; returns one line per change. A record that changed gets a new version, so a form opened before is refused as stale.
 */
export async function syncRealHoney(): Promise<string[]> {
  const db = getDb();
  const sqlite = getEngine().sqlite;
  const flag = (must(await db.from("settings").select("*").eq("key", "config_sync_realhoney")) as { value?: { done?: boolean } }[])[0];
  if (flag?.value?.done) return [];
  const log: string[] = [];
  const now = new Date().toISOString();
  const productText = ["description", "seo_title", "seo_description"];
  const productJson = ["chips", "facts", "faqs", "why", "how_to"];
  for (const p of sqlite.prepare("SELECT * FROM products").all() as Record<string, unknown>[]) {
    const patch: Record<string, string> = {};
    for (const c of productText) {
      if (typeof p[c] === "string" && REAL_HONEY_MAP[p[c] as string]) patch[c] = swapReal(p[c], log, `product ${p.slug} ${c}`) as string;
    }
    for (const c of productJson) {
      if (typeof p[c] !== "string") continue;
      try {
        const before = JSON.parse(p[c] as string);
        const n = log.length;
        const after = swapReal(before, log, `product ${p.slug} ${c}`);
        if (log.length > n) patch[c] = JSON.stringify(after);
      } catch {
        /* unreadable JSON: leave it */
      }
    }
    if (Object.keys(patch).length) {
      const sets = Object.keys(patch).map((k) => `${k} = ?`).join(", ");
      sqlite.prepare(`UPDATE products SET ${sets}, version = version + 1, updated_at = ? WHERE id = ?`).run(...Object.values(patch), now, p.id);
    }
  }
  for (const table of ["pages_content", "settings"] as const) {
    for (const r of sqlite.prepare(`SELECT key, value FROM ${table}`).all() as { key: string; value: string }[]) {
      if (r.key.startsWith("config_sync")) continue;
      try {
        const n = log.length;
        const after = swapReal(JSON.parse(r.value), log, `${table} ${r.key}`);
        if (log.length > n) sqlite.prepare(`UPDATE ${table} SET value = ?, version = version + 1, updated_at = ? WHERE key = ?`).run(JSON.stringify(after), now, r.key);
      } catch {
        /* unreadable JSON: leave it */
      }
    }
  }
  must(await db.from("settings").upsert({ key: "config_sync_realhoney", value: { done: true, changes: log } }, { onConflict: "key" }));
  if (log.length) {
    must(await db.from("audit_log").insert({ actor_id: null, actor_email: "system", action: "real_honey_migrate", entity: "content", entity_id: "real_honey", details: { changes: log } }));
    console.log(`[miel] "100% real honey" sync: ${log.length} change(s)`);
  }
  return log;
}

/**
 * Card images, once per product (settings key "config_sync_cards"): a product with NO card image gets the matched studio card, as long as it still has
 * the built-in carton front among its photos (the studio card shows that carton: a product whose artwork was replaced keeps its own primary photo).
 * A card image that is already set is never touched, and once a product is done the admin's choice stays for good.
 */
export async function syncCardImages(): Promise<string[]> {
  const db = getDb();
  const flag = (must(await db.from("settings").select("*").eq("key", "config_sync_cards")) as { value?: { done?: string[] } }[])[0];
  const done = new Set<string>(flag?.value?.done ?? []);
  const log: string[] = [];
  for (const p of configProducts) {
    if (done.has(p.slug)) continue;
    const prod = (must(await db.from("products").select("*").eq("slug", p.slug)) as Record<string, any>[])[0];
    if (!prod) continue;
    const front = `/images/products/${p.slug}/${p.slug}-carton-front`;
    const rows = must(await db.from("product_images").select("src").eq("product_id", prod.id)) as { src: string }[];
    if (p.card && !prod.card_src && rows.some((r) => r.src === front)) {
      must(await db.from("products").update({ card_src: p.card.src, card_fit: "cover", card_focal_x: 50, card_focal_y: 50 }).eq("id", prod.id));
      log.push(`${p.slug}: studio card image set`);
    }
    done.add(p.slug);
  }
  must(await db.from("settings").upsert({ key: "config_sync_cards", value: { done: [...done] } }, { onConflict: "key" }));
  if (log.length) console.log(`[miel] card images: ${log.join(" | ")}`);
  return log;
}
