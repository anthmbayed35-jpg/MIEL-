import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", async () => (await import("../support/mocks")).navigationMock);
vi.mock("next/headers", async () => (await import("../support/mocks")).headersMock);
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

import { closeEngine, getEngine } from "../../lib/db/core";
import { products as configProducts } from "@/config/products";
import { syncHeroSlideshow } from "@/lib/seed";
import { imageHealth, whyBroken } from "@/lib/image-health";
import { listLibrary, replaceEverywhere } from "@/lib/media-library";
import { imagesSig } from "@/lib/product-images";
import { parseUpload, saveProductImage } from "@/lib/storage";
import { GET as serve } from "@/app/uploads/[file]/route";
import { h, ID, resetState, testDir } from "../support/state";
import { seedStore } from "../support/seed";

sharp.cache(false);
const sql = () => getEngine().sqlite;
const uploads = () => path.join(testDir(), "uploads");
const img = async (w = 1200, hh = 1500) => new File([new Uint8Array(await sharp({ create: { width: w, height: hh, channels: 3, background: "#DAFC69" } }).jpeg().toBuffer())], "p.jpg", { type: "image/jpeg" });
const upload = async (w?: number, hh?: number) => saveProductImage(await img(w, hh));
const cfg = (slug: string) => configProducts.find((p) => p.slug === slug)!;
const ANGLE = (slug: string) => cfg(slug).images.find((i) => i.kind === "carton-angle")!.src;
const SACHETS = (slug: string) => cfg(slug).images.find((i) => i.kind === "sachets")!.src;

let S: Awaited<ReturnType<typeof seedStore>>;
beforeEach(async () => {
  resetState();
  S = await seedStore();
  sql().prepare("DELETE FROM pages_content").run();
  sql().prepare("DELETE FROM settings WHERE key LIKE 'config_sync%'").run();
});

/** A slideshow as the admin saved it before the carton packaging: a copy of the old default slides. */
const oldSlide = (slug: string, name: string, extra: Record<string, unknown> = {}) => ({
  id: `default-${slug}`, name, enabled: true,
  bg: `/media/lifestyle/${slug}-1-16x9.webp`, bgPhone: `/media/lifestyle/${slug}-1-4x5.webp`, video: null, poster: null,
  overlay: "dark", opacity: 70, headline: `${name}\nHONEY FOR IT`, headlineColor: "off-white",
  product: `/images/products/${slug}/${slug}-pouch-hero`, productKind: "photo", productAlt: `${name} pouch, black with gold lettering and pomegranate`,
  second: `/images/products/${slug}/${slug}-sachet-open`, secondKind: "photo", position: "right", focal: { x: 50, y: 50 }, tilt: slug === "gold" ? 7 : -8,
  text: `My own line for ${name}.`, buttonLabel: `SHOP ${name}`, buttonHref: `/products/${slug}`, pill: "", ...extra,
});
const saveHero = (slides: unknown[]) => sql().prepare("INSERT INTO pages_content (key, value, version) VALUES ('hero_slides', ?, 3)").run(JSON.stringify({ settings: {}, slides }));
const heroRec = () => {
  const r = sql().prepare("SELECT value, version FROM pages_content WHERE key = 'hero_slides'").get() as { value: string; version: number };
  return { slides: JSON.parse(r.value).slides as Record<string, any>[], version: r.version };
};

describe("the saved hero slideshow still pointed at the deleted pouch files", () => {
  it("replaces only the picture fields of the default slides that were never re-imaged, and says exactly what it did", async () => {
    const own = await upload();
    saveHero([
      oldSlide("red-burn", "RED BURN"),
      oldSlide("gold", "GOLD"),
      oldSlide("creatine", "CREATINE", { product: own, productKind: "cutout", productAlt: "My own picture", second: null, bg: own, tilt: 3 }), // the admin's own pictures
    ]);
    const log = await syncHeroSlideshow();
    const { slides, version } = heroRec();
    const [red, gold, cre] = slides;
    expect(red).toMatchObject({ product: ANGLE("red-burn"), productKind: "cutout", productAlt: "RED BURN carton, 12 sachets", second: SACHETS("red-burn"), secondKind: "cutout", bg: "/media/slides/slide-red-burn-16x9.webp", bgPhone: "/media/slides/slide-red-burn-4x5.webp", tilt: -8 });
    expect(gold).toMatchObject({ product: ANGLE("gold"), productAlt: "GOLD carton, 12 sachets", tilt: -8 }); // the old default tilt of 7 becomes -8
    // never touched: words, button, position, colours, order, enabled
    expect(red).toMatchObject({ headline: "RED BURN\nHONEY FOR IT", text: "My own line for RED BURN.", buttonLabel: "SHOP RED BURN", position: "right", enabled: true, opacity: 70 });
    expect(slides.map((s) => s.id)).toEqual(["default-red-burn", "default-gold", "default-creatine"]);
    // a slide with its own uploaded pictures is skipped completely
    expect(cre).toMatchObject({ product: own, productAlt: "My own picture", bg: own, tilt: 3 });
    expect(version).toBe(4); // the version went up: a form opened before is refused as stale
    expect(log.join("\n")).toMatch(/RED BURN.*product.*alt text.*sachets.*background.*phone background/);
    expect(log.join("\n")).not.toMatch(/CREATINE/);
    expect(JSON.stringify(heroRec().slides)).not.toMatch(/pouch|pomegranate|sachet-open|pouch-hero/);
    expect((sql().prepare("SELECT COUNT(*) n FROM audit_log WHERE action = 'hero_slides_migrate'").get() as { n: number }).n).toBe(1);
  });

  it("an edited alt text is kept, an edited background is kept, and a leftover pouch word in the words is reported but not rewritten", async () => {
    saveHero([oldSlide("red-burn", "RED BURN", { productAlt: "Our hero carton", bg: "/uploads/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa@480-768@900x600", text: "The pouch for the long run." })]);
    const log = await syncHeroSlideshow();
    const [s] = heroRec().slides;
    expect(s).toMatchObject({ productAlt: "Our hero carton", bg: "/uploads/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa@480-768@900x600", text: "The pouch for the long run.", product: ANGLE("red-burn") });
    expect(log.join("\n")).toMatch(/the text still says "The pouch/);
  });

  it("runs once: the second start changes nothing, and with no saved slideshow it only records that it ran", async () => {
    saveHero([oldSlide("red-burn", "RED BURN")]);
    expect((await syncHeroSlideshow()).length).toBeGreaterThan(0);
    const v = heroRec().version;
    expect(await syncHeroSlideshow()).toEqual([]);
    expect(heroRec().version).toBe(v);
    sql().prepare("DELETE FROM pages_content").run();
    sql().prepare("DELETE FROM settings WHERE key = 'config_sync_hero'").run();
    expect(await syncHeroSlideshow()).toEqual([]);
    expect(sql().prepare("SELECT value FROM settings WHERE key = 'config_sync_hero'").get()).toEqual({ value: expect.stringContaining("done") });
    expect(sql().prepare("SELECT 1 FROM pages_content WHERE key = 'hero_slides'").get()).toBeUndefined(); // nothing is written for the defaults
  });
});

describe("image health", () => {
  const photo = (id: string, src: string, n = 0) => sql().prepare("INSERT INTO product_images (id, product_id, kind, src, alt, label, sort) VALUES (?, ?, 'extra', ?, 'alt text', 'X', ?)").run(id, S.red.id, src, n);
  it("resolves built-in photos, uploads and /media files, and lists every record whose picture is missing", async () => {
    const ok = await upload();
    photo("p1", ANGLE("red-burn"), 0);
    photo("p2", ok, 1);
    photo("p3", "/images/products/red-burn/red-burn-pouch-hero", 2); // deleted long ago
    photo("p4", "/uploads/11111111-1111-4111-8111-111111111111@480-768-1080@1200x1500", 3); // upload lost from the volume
    saveHero([oldSlide("gold", "GOLD", { product: "/images/products/gold/gold-pouch-hero", second: SACHETS("gold"), bg: "/media/slides/slide-gold-16x9.webp", bgPhone: "/media/slides/nope-4x5.webp" })]);
    const hl = imageHealth();
    const found = hl.problems.map((p) => `${p.area} | ${p.label} | ${p.src}`);
    expect(found).toContain("Product photo | RED BURN, image 3 (extra) | /images/products/red-burn/red-burn-pouch-hero");
    expect(found.some((f) => f.includes("image 4") && f.includes("11111111-1111-4111"))).toBe(true);
    expect(found.some((f) => f.startsWith("Hero slide") && f.includes("product image") && f.includes("gold-pouch-hero"))).toBe(true);
    expect(found.some((f) => f.includes("phone background") && f.includes("nope-4x5"))).toBe(true);
    expect(found.some((f) => f.includes("sachets image"))).toBe(false); // the sachets picture is fine
    expect(hl.problems.every((p) => p.href.startsWith("/admin/") && p.why.length > 5)).toBe(true);
    expect(hl.checked).toBeGreaterThanOrEqual(8);
  });
  it("is clean when everything resolves, and an https address is counted as external, not fetched", async () => {
    photo("p1", ANGLE("red-burn"));
    photo("p2", await upload(), 1);
    photo("p3", "https://cdn.example/x.webp", 2);
    const hl = imageHealth();
    expect(hl.problems).toEqual([]);
    expect(hl.external).toBe(1);
    expect(whyBroken("")).toMatch(/empty/);
    expect(whyBroken("/etc/passwd")).toMatch(/cannot serve/);
  });
});

describe("the media library", () => {
  const photo = (id: string, src: string, n = 0) => sql().prepare("INSERT INTO product_images (id, product_id, kind, src, alt, label, sort) VALUES (?, ?, 'extra', ?, 'keep my alt', 'X', ?)").run(id, S.red.id, src, n);
  it("lists built-in photos and uploads with where they are used, and an unused upload on the volume", async () => {
    const used = await upload();
    const loose = await upload();
    photo("a", used);
    saveHero([oldSlide("gold", "GOLD", { product: used, second: null })]);
    const lib = await listLibrary();
    const u = lib.find((i) => i.src === used)!;
    expect(u.usages.map((x) => x.area).sort()).toEqual(["Hero slide", "Product photo"]);
    expect(u).toMatchObject({ builtin: false, width: 1200, height: 1500, broken: null });
    expect(lib.find((i) => i.src.startsWith(`/uploads/${parseUpload(loose)!.id}`))!.usages).toEqual([]);
    expect(lib.some((i) => i.builtin && i.src === ANGLE("red-burn") && !i.broken)).toBe(true);
  });
  it("replace everywhere changes the product photo and the hero slide, keeps alt text and position, removes the old files, and refuses a bad request", async () => {
    const oldSrc = await upload();
    const other = await upload();
    photo("a", other, 0);
    photo("b", oldSrc, 1);
    saveHero([oldSlide("gold", "GOLD", { product: oldSrc, second: null })]);
    const fresh = await upload(1300, 1600);
    expect(replaceEverywhere(oldSrc, fresh)).toEqual({ products: 1, slides: 1, gallery: 0 });
    expect(sql().prepare("SELECT src, alt, sort FROM product_images WHERE id = 'b'").get()).toEqual({ src: fresh, alt: "keep my alt", sort: 1 });
    expect(heroRec().slides[0].product).toBe(fresh);
    expect(heroRec().version).toBe(4);
    expect(fs.existsSync(path.join(uploads(), `${parseUpload(oldSrc)!.id}-480.webp`))).toBe(false);
    expect(() => replaceEverywhere(fresh, fresh)).toThrow(/different/);
    expect(() => replaceEverywhere(oldSrc, other)).toThrow(/Nothing uses/);
    expect(() => replaceEverywhere(fresh, ANGLE("gold"))).toThrow(/Upload the new picture/);
  });
});

describe("uploaded photos survive a restart", () => {
  it("after the connection is dropped and reopened (a new process reading the same volume) the records, the files and the served bytes are all still there", async () => {
    h.user = { id: ID.manager, email: "manager@t.test" };
    const { saveProductImages } = await import("@/app/admin/(app)/products/actions");
    const src = await upload();
    const fd = new FormData();
    fd.set("product_id", S.red.id);
    fd.set("sig", imagesSig(S.red.id));
    fd.set("payload", JSON.stringify([{ src, alt: "RED BURN carton, 12 sachets", label: "CARTON", kind: "extra", focalX: 30, focalY: 70 }]));
    expect(await saveProductImages(null, fd)).toMatchObject({ ok: expect.stringMatching(/1 added/) });
    const before = imagesSig(S.red.id);

    closeEngine(); // the process ends: nothing is kept in memory
    vi.resetModules();
    const fresh = await import("../../lib/db/core");
    const row = fresh.getEngine().sqlite.prepare("SELECT src, alt, focal_x, focal_y FROM product_images WHERE product_id = ?").get(S.red.id);
    expect(row).toEqual({ src, alt: "RED BURN carton, 12 sachets", focal_x: 30, focal_y: 70 });
    expect((await import("@/lib/product-images")).imagesSig(S.red.id)).toBe(before);
    expect((await import("@/lib/image-health")).whyBroken(src)).toBeNull();
    const u = parseUpload(src)!;
    const res = await serve(new Request(`https://miel.example/uploads/${u.id}-768.webp`), { params: Promise.resolve({ file: `${u.id}-768.webp` }) });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/webp");
    expect((await res.arrayBuffer()).byteLength).toBeGreaterThan(100);
    expect(fs.existsSync(uploads())).toBe(true); // DATA_DIR/uploads, next to the database file: the Railway volume in production
    expect(path.dirname(fresh.databasePath())).toBe(testDir());
  });
});
