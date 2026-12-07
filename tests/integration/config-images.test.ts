import { beforeEach, describe, expect, it } from "vitest";
import { getEngine } from "../../lib/db/core";
import { products as configProducts } from "@/config/products";
import { syncCartonPackaging, syncConfigImages } from "@/lib/seed";
import { resetState } from "../support/state";

const sql = () => getEngine().sqlite;
const images = (slug: string) => sql().prepare("SELECT kind, src, label, sort FROM product_images WHERE product_id = (SELECT id FROM products WHERE slug = ?) ORDER BY sort").all(slug) as { kind: string; src: string; label: string; sort: number }[];
const product = (slug: string) => sql().prepare("SELECT * FROM products WHERE slug = ?").get(slug) as Record<string, any>;
const cfg = (slug: string) => configProducts.find((p) => p.slug === slug)!;
const OLD_KINDS = ["pouch-hero", "flat-lay", "sachet-open", "ingredients"];

/** A live database as it was before the carton packaging: the three products with the four pouch photos the config seeded, and the old RED BURN text. */
function pouchDb() {
  const e = getEngine().sqlite;
  const ins = e.prepare("INSERT INTO products (id, slug, name, status, glow, flavor, description, facts, faqs) VALUES (?, ?, ?, 'active', ?, ?, ?, ?, ?)");
  const facts = (flavor: string) => JSON.stringify([{ label: "Flavor", value: flavor }, { label: "Sachets per pouch", value: "12" }]);
  ins.run("p-red", "red-burn", "RED BURN", cfg("red-burn").glow, "Pomegranate + beet", "Pomegranate and beet in real honey. Built for the long run, the long ride, the long grind.", facts("POMEGRANATE + BEET"), JSON.stringify([{ q: "What's in it?", a: "Honey with pomegranate and beet. Full ingredient list in the section above. [PLACEHOLDER]" }]));
  ins.run("p-gold", "gold", "GOLD", cfg("gold").glow, "Vanilla + 150mg caffeine", "Smooth vanilla honey.", facts("VANILLA"), "[]");
  ins.run("p-cre", "creatine", "CREATINE", cfg("creatine").glow, "5g creatine", "Creatine honey.", facts("x"), "[]");
  const img = e.prepare("INSERT INTO product_images (id, product_id, kind, src, alt, label, sort) VALUES (?, ?, ?, ?, 'old alt', 'OLD', ?)");
  for (const [pid, slug] of [["p-red", "red-burn"], ["p-gold", "gold"], ["p-cre", "creatine"]] as const) OLD_KINDS.forEach((k, n) => img.run(`${pid}-${n}`, pid, k, `/images/products/${slug}/${slug}-${k}`, n));
}

beforeEach(() => resetState());

describe("an existing database picks up the carton packaging once", () => {
  it("replaces the untouched pouch photos by the carton photos of the config, in config order", async () => {
    pouchDb();
    await syncConfigImages();
    for (const slug of ["red-burn", "gold", "creatine"]) {
      expect(images(slug).map((i) => i.src), slug).toEqual(cfg(slug).images.map((i) => i.src));
      expect(images(slug).map((i) => i.kind), slug).not.toEqual(expect.arrayContaining(OLD_KINDS));
    }
    expect(images("red-burn")[0]).toMatchObject({ kind: "carton", sort: 0 });
  });

  it("keeps a photo the admin uploaded, after the carton photos", async () => {
    pouchDb();
    sql().prepare("INSERT INTO product_images (id, product_id, kind, src, alt, label, sort) VALUES ('mine', 'p-gold', 'extra', '/uploads/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa@480-768@900x1125', 'mine', 'MINE', 9)").run();
    await syncConfigImages();
    const gold = images("gold");
    expect(gold.map((i) => i.src).slice(0, cfg("gold").images.length)).toEqual(cfg("gold").images.map((i) => i.src));
    expect(gold[gold.length - 1].src).toContain("/uploads/");
    expect(gold).toHaveLength(cfg("gold").images.length + 1);
  });

  it("a product whose pouch photos the admin already replaced is not touched", async () => {
    pouchDb();
    sql().prepare("DELETE FROM product_images WHERE product_id = 'p-cre'").run();
    sql().prepare("INSERT INTO product_images (id, product_id, kind, src, alt, label, sort) VALUES ('own', 'p-cre', 'extra', '/uploads/bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb@480-768@900x1125', 'own', 'OWN', 0)").run();
    sql().prepare("INSERT INTO settings (key, value) VALUES ('config_sync', ?)").run(JSON.stringify({ images: ["creatine"] })); // the first-photo sync already ran for it
    await syncConfigImages();
    expect(images("creatine").map((i) => i.kind)).toEqual(["extra"]);
  });

  it("updates text only where it still equals the old seeded value: pomegranate goes, ingredients fill only while empty, fact labels say box", async () => {
    pouchDb();
    sql().prepare("UPDATE products SET description = 'My own words about GOLD.' WHERE slug = 'gold'").run();
    await syncConfigImages();
    const red = product("red-burn");
    expect(red.flavor).toBe("Beetroot");
    expect(red.description).toBe(cfg("red-burn").description);
    expect(JSON.parse(red.facts)).toEqual([{ label: "Flavor", value: "Beetroot" }, { label: "Sachets per box", value: "12" }]);
    expect(JSON.parse(red.faqs)[0].a).toBe(cfg("red-burn").faqs[0].a);
    expect(red.ingredients).toBe("Raw Honey, Beetroot Powder, Potassium Citrate, Sea Salt, Citric Acid");
    expect(JSON.stringify(red)).not.toMatch(/pomegranate/i);
    const gold = product("gold");
    expect(gold.description).toBe("My own words about GOLD."); // edited in the admin: left alone
    expect(gold.flavor).toBe("Vanilla + 150mg caffeine");
    expect(gold.ingredients).toBeNull();
    expect(JSON.parse(gold.facts)[1].label).toBe("Sachets per box");
    expect(gold.og_image).toBe("/images/og/gold.png");
  });

  it("ingredients the owner already typed are not replaced", async () => {
    pouchDb();
    sql().prepare("UPDATE products SET ingredients = 'Whatever the owner typed' WHERE slug = 'red-burn'").run();
    await syncConfigImages();
    expect(product("red-burn").ingredients).toBe("Whatever the owner typed");
  });

  it("is idempotent: the second run changes nothing, and a photo the admin deletes afterwards never comes back", async () => {
    pouchDb();
    await syncConfigImages();
    expect(await syncCartonPackaging()).toEqual([]);
    sql().prepare("DELETE FROM product_images WHERE product_id = 'p-gold' AND kind = 'sachets'").run();
    await syncConfigImages();
    expect(images("gold").map((i) => i.kind)).not.toContain("sachets");
    expect(sql().prepare("SELECT value FROM settings WHERE key = 'config_sync_cartons'").get()).toEqual({ value: expect.stringContaining("creatine") });
  });

  it("a brand-new database seeded from the config gets the carton set at once and has nothing left to migrate", async () => {
    const { seedBase } = await import("@/lib/seed");
    await seedBase();
    expect(images("red-burn")).toHaveLength(4);
    expect(images("gold")).toHaveLength(6);
    expect(images("creatine")).toHaveLength(6);
    expect(await syncCartonPackaging()).toEqual([]);
  });
});
