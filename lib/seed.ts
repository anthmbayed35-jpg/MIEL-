import { products as configProducts } from "@/config/products";
import {
  DEFAULT_ANNOUNCEMENT, DEFAULT_FAQ, DEFAULT_HERO, DEFAULT_NOTIFICATIONS, DEFAULT_POLICIES, DEFAULT_STORE, DEFAULT_TRACKING, DEFAULT_ZONES,
} from "@/config/content";
import { SACHETS_PER_POUCH } from "@/config/site";
import { getEngine } from "./db/core";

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
    const weight = Number(p.chips.find((c) => /G EACH/.test(c))?.match(/[\d.]+/)?.[0]) || null;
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
  return added + (await syncCartonPackaging()).length;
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
