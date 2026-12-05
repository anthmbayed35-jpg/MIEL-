import { describe, expect, it } from "vitest";
import { applyCopy } from "../../config/apply-copy";
import { allCollections, defaultCollection, DEFAULT_HANDLE, resolveCollection, sanitizeCollections, validateCollections, type Collection } from "../../config/collections";
import { products as base } from "../../config/products";

const products = base.map((p) => applyCopy(p));
const col = (o: Partial<Collection> = {}): Collection => ({ ...defaultCollection(products), ...o });

describe("collections", () => {
  it("default: THE LINEUP, handle the-lineup, every product in the product order, all shown", () => {
    const [c] = allCollections(null, products);
    expect(c.handle).toBe(DEFAULT_HANDLE);
    expect(c.title).toBe("THE LINEUP");
    expect(c.line).toBe("Three honeys. One job: fuel the grind.");
    expect(c.products.map((p) => p.slug)).toEqual(products.map((p) => p.slug));
    expect(c.products.map((p) => p.slug).slice(0, 3)).toEqual(["red-burn", "gold", "creatine"]);
  });

  it("a saved order and hidden flags are followed; a product added later is appended and shown; a removed product drops out", () => {
    const saved = col({ items: [{ productId: products[1].id, visible: true }, { productId: "gone", visible: true }, { productId: products[0].id, visible: false }] });
    const r = resolveCollection(saved, products);
    expect(r.products.map((p) => p.slug)).toEqual([products[1].slug, products[2].slug]); // gold, then the new one; red burn is hidden
    expect(r.items.map((i) => i.product.slug)).toEqual([products[1].slug, products[0].slug, products[2].slug]);
  });

  it("validate: handle rules, unique handles, title, forbidden wording, the Lineup cannot be removed, at most six", () => {
    expect(validateCollections([col()])).toEqual([]);
    expect(validateCollections([col({ handle: "Bad Handle" })]).join(" ")).toMatch(/handle/);
    expect(validateCollections([col({ handle: "new" })]).join(" ")).toMatch(/reserved/);
    expect(validateCollections([col(), col({ id: "x", handle: DEFAULT_HANDLE })]).join(" ")).toMatch(/already uses/);
    expect(validateCollections([col({ title: "" })]).join(" ")).toMatch(/title/);
    expect(validateCollections([col({ line: "Limited offer" })]).join(" ")).toMatch(/not allowed/);
    expect(validateCollections([col({ id: "other", handle: "other" })]).join(" ")).toMatch(/cannot be removed/);
    expect(validateCollections(Array.from({ length: 7 }, (_, i) => col({ id: i === 0 ? "lineup" : `c${i}`, handle: `h${i}x` })), 7).join(" ")).toMatch(/At most/);
  });

  it("sanitize: lengths cut, junk dropped, duplicates removed, the Lineup first", () => {
    const l = sanitizeCollections({ collections: [{ id: "x", handle: "A-B", title: "T".repeat(99), items: [{ productId: "p", visible: false }, { productId: "p" }, { nope: 1 }] }, { id: "lineup", handle: "the-lineup", title: "THE LINEUP" }] });
    expect(l[0].id).toBe("lineup");
    expect(l[1].title).toHaveLength(40);
    expect(l[1].handle).toBe("a-b");
    expect(l[1].items).toEqual([{ productId: "p", visible: false }]);
    expect(sanitizeCollections("junk")).toEqual([]);
  });
});
