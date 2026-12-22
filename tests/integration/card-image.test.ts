import { beforeEach, describe, expect, it } from "vitest";
import { getEngine } from "../../lib/db/core";
import { cardOf, cleanCard, imagesSig, isReferenced, saveImages, cleanItems } from "@/lib/product-images";
import { seedBase, syncCardImages } from "@/lib/seed";
import { resetState } from "../support/state";

const sql = () => getEngine().sqlite;
const id = (slug: string) => (sql().prepare("SELECT id FROM products WHERE slug = ?").get(slug) as { id: string }).id;
const card = (slug: string) => cardOf(id(slug));
const items = (pid: string) =>
  (sql().prepare("SELECT id, src, alt, label, kind, focal_x, focal_y FROM product_images WHERE product_id = ? ORDER BY sort").all(pid) as Record<string, unknown>[]).map((r) => ({ ...r, focalX: r.focal_x, focalY: r.focal_y }));
/** An existing database as it was before card images: no card chosen, the migration step not yet done. */
const beforeCards = () => {
  sql().prepare("UPDATE products SET card_src = NULL, card_fit = 'cover'").run();
  sql().prepare("DELETE FROM settings WHERE key = 'config_sync_cards'").run();
};

beforeEach(async () => {
  resetState();
  await seedBase();
});

describe("card images", () => {
  it("a new database gets the matched studio card for each flavour", () => {
    for (const slug of ["red-burn", "gold", "creatine"]) expect(card(slug).src, slug).toBe(`/images/products/${slug}/${slug}-card`);
  });

  it("an existing database gets them once, never over a card that is already set, and never over replaced artwork", async () => {
    beforeCards();
    const mine = "/images/products/gold/gold-gallery-1";
    sql().prepare("UPDATE products SET card_src = ? WHERE slug = 'gold'").run(mine);
    sql().prepare("DELETE FROM product_images WHERE product_id = ? AND src LIKE '%carton-front'").run(id("creatine"));
    expect((await syncCardImages()).length).toBe(1);
    expect(card("red-burn").src).toBe("/images/products/red-burn/red-burn-card");
    expect(card("gold").src).toBe(mine);
    expect(card("creatine").src).toBe("");
    // the admin's later choice stays for good
    sql().prepare("UPDATE products SET card_src = NULL WHERE slug = 'red-burn'").run();
    expect(await syncCardImages()).toEqual([]);
    expect(card("red-burn").src).toBe("");
  });

  it("saving: only pictures of this site, part of the stale-save signature, and a card-only picture counts as used", () => {
    expect(() => cleanCard({ src: "https://example.com/x.jpg" })).toThrow(/Card image/);
    expect(() => cleanCard({ src: "/images/products/gold/nope" })).toThrow(/Card image/);
    const pid = id("gold");
    const sig = imagesSig(pid);
    const list = cleanItems(pid, items(pid));
    const r = saveImages(pid, list, sig, cleanCard({ src: "/images/products/gold/gold-gallery-2", fit: "cover", focalX: 130, focalY: 20 }));
    expect(r.card).toBe(true);
    expect(card("gold")).toEqual({ src: "/images/products/gold/gold-gallery-2", fit: "cover", focalX: 100, focalY: 20 });
    expect(() => saveImages(pid, list, sig)).toThrow(); // the page was opened before the card changed
    sql().prepare("DELETE FROM product_images WHERE src = '/images/products/gold/gold-gallery-2'").run();
    expect(isReferenced("/images/products/gold/gold-gallery-2")).toBe(true);
  });
});
