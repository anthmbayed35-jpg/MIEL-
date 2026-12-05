import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { galleryPhotos, packshot, products, scenes, type PhotoKind, type ProductPhoto } from "@/config/products";
import { photoMeta } from "@/config/photos.generated";

const ROOT = path.resolve(__dirname, "../..");
const exists = (p: string) => fs.existsSync(path.join(ROOT, p));
const bySlug = (s: string) => products.find((p) => p.slug === s)!;
const SLUGS = ["red-burn", "gold", "creatine"];
const walk = (dir: string): string[] =>
  fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)])) : [];

describe("product photos (carton packaging)", () => {
  it("every product has the carton front, the angled carton and the sachets, then its gallery scenes", () => {
    for (const slug of SLUGS) expect(bySlug(slug).images.slice(0, 3).map((i) => i.kind), slug).toEqual(["carton", "carton-angle", "sachets"]);
    expect(scenes(bySlug("red-burn")).map((i) => i.src.split("/").pop())).toEqual(["red-burn-gallery-3"]);
    for (const slug of ["gold", "creatine"]) expect(scenes(bySlug(slug)).map((i) => i.src.split("/").pop()), slug).toEqual([1, 2, 3].map((n) => `${slug}-gallery-${n}`));
    for (const p of products) for (const im of p.images) expect(["carton", "carton-angle", "sachets", "extra"], `${p.slug} ${im.src}`).toContain(im.kind);
  });

  it("the main packshot is the primary (first) photo, which the config makes the carton front", () => {
    for (const slug of SLUGS) expect(packshot(bySlug(slug))?.src, slug).toBe(`/images/products/${slug}/${slug}-carton-front`);
  });

  describe("the gallery builder shows exactly the saved photos", () => {
    const photo = (kind: PhotoKind, name: string): ProductPhoto => ({ kind, src: `/images/products/red-burn/${name}`, alt: `alt ${name}`, label: name.toUpperCase() });
    const saved = [photo("carton", "front"), photo("carton-angle", "angle"), photo("sachets", "sachets"), photo("extra", "pour")];

    it("4 saved photos give exactly those 4, in the saved order, cut-outs included, nothing added", () => {
      const g = galleryPhotos({ images: saved });
      expect(g.map((i) => i.src.split("/").pop())).toEqual(["front", "angle", "sachets", "pour"]);
      expect(g).toEqual(saved);
      expect(g).not.toBe(saved); // a copy: the record is never changed
    });
    it("follows a reorder and a different primary, and never adds default, seeded or lifestyle pictures when there are fewer than three scenes", () => {
      const re = [saved[3], saved[0]];
      const g = galleryPhotos({ images: re });
      expect(g.map((i) => i.src.split("/").pop())).toEqual(["pour", "front"]);
      expect(g.every((i) => !/lifestyle|\/media\//.test(i.src))).toBe(true);
      expect(g).toHaveLength(2);
    });
    it("no saved photos: an empty list (the gallery shows its placeholders), not invented pictures", () => {
      expect(galleryPhotos({ images: [] })).toEqual([]);
    });
    it("for the real products it is their whole saved list", () => {
      for (const p of products) expect(galleryPhotos(p), p.slug).toEqual(p.images);
      expect(galleryPhotos(bySlug("red-burn")).map((i) => i.alt)).toEqual([
        "RED BURN carton, 12 sachets",
        "RED BURN carton, angled view",
        "Three RED BURN sachets, matte black with the M+ logo",
        "RED BURN sachet with red honey pouring, beside sliced beetroot and sea salt",
      ]);
    });
  });

  it("every photo is processed: AVIF + WebP at 480/768/1080 (cut-outs up to 1600) on disk, with width/height and a blur placeholder", () => {
    for (const p of products) {
      for (const im of p.images) {
        const m = photoMeta[im.src];
        expect(m, im.src).toBeTruthy();
        expect(m.widths.slice(0, 3), im.src).toEqual([480, 768, 1080]);
        expect(m.blur.startsWith("data:image/webp;base64,"), im.src).toBe(true);
        for (const w of m.widths) for (const ext of ["avif", "webp"]) expect(exists(`public${im.src}-${w}.${ext}`), `${im.src}-${w}.${ext}`).toBe(true);
        if (im.kind === "extra") expect(m.width / m.height, im.src).toBeCloseTo(0.8, 2); // gallery scenes are 4:5
      }
    }
  });

  it("the cut-outs keep their transparent background", async () => {
    for (const slug of SLUGS)
      for (const k of ["carton-front", "carton-angle", "sachets"]) {
        const meta = await sharp(path.join(ROOT, `assets-src/${slug}/${slug}-${k}.webp`)).metadata();
        expect(meta.hasAlpha, `${slug}-${k}`).toBe(true);
        expect(meta.height!, `${slug}-${k}`).toBeLessThanOrEqual(2000);
      }
  });

  it("naming: /images/products/<slug>/<slug>-(carton-front|carton-angle|sachets|gallery-n)", () => {
    for (const slug of SLUGS)
      for (const im of bySlug(slug).images) expect(im.src, `${slug} ${im.kind}`).toMatch(new RegExp(`^/images/products/${slug}/${slug}-(carton-front|carton-angle|sachets|gallery-[123])$`));
  });

  it("no pouch picture is left anywhere: no file, no source, no config entry, no generated metadata", () => {
    for (const dir of ["public", "assets-src", "app"]) expect(walk(path.join(ROOT, dir)).filter((f) => /pouch/i.test(path.basename(f))), dir).toEqual([]);
    expect(Object.keys(photoMeta).filter((k) => /pouch|flat-lay|sachet-open|ingredients/i.test(k))).toEqual([]);
    expect(JSON.stringify(products.map((p) => p.images))).not.toMatch(/pouch|flat-lay|sachet-open/i);
  });

  it("the sources are web-sized (cut-outs under 300 KB, gallery under 250 KB), and the raw folders are git-ignored and absent from the repo", () => {
    for (const f of walk(path.join(ROOT, "assets-src"))) {
      const kb = fs.statSync(f).size / 1000;
      expect(kb, f).toBeLessThan(/gallery/.test(f) ? 250 : 300);
    }
    const ignore = fs.readFileSync(path.join(ROOT, ".gitignore"), "utf8");
    expect(ignore).toMatch(/^\/?incoming-images\/?$/m);
    expect(ignore).toMatch(/^\/?media-incoming\/?$/m);
  });

  it("RED BURN has no pomegranate anywhere and lists its confirmed ingredients; the others stay TBC", () => {
    const red = bySlug("red-burn");
    expect(JSON.stringify(red)).not.toMatch(/pomegranate/i);
    expect(red.ingredients).toBe("Raw Honey, Beetroot Powder, Potassium Citrate, Sea Salt, Citric Acid");
    for (const slug of ["gold", "creatine"]) expect(bySlug(slug).ingredients, slug).toBeNull();
    for (const slug of SLUGS) {
      expect(bySlug(slug).allergens, slug).toBeNull();
      expect(bySlug(slug).facts.some((f) => f.value === null), slug).toBe(true); // TBC placeholders stay
    }
  });

  it("alt text describes only what is visible: specific, short, no health or performance claims, and the carton is called a carton", () => {
    const claims = /health|healthy|cure|treat|prevent|boost|energi[sz]e|immune|detox|muscle|strength|performance|recover|fat burn|weight loss|doctor|clinical|proven|focus|stamina/i;
    for (const slug of SLUGS)
      for (const im of bySlug(slug).images) {
        expect(im.alt.length, im.alt).toBeGreaterThan(20);
        expect(im.alt.length, im.alt).toBeLessThan(170);
        expect(im.alt, im.alt).not.toMatch(claims);
        expect(im.alt, im.alt).not.toMatch(/pouch|pomegranate/i);
      }
    expect(packshot(bySlug("red-burn"))?.alt).toBe("RED BURN carton, 12 sachets");
    expect(bySlug("gold").images.map((i) => i.alt).join(" ")).toMatch(/vanilla/i);
  });

  it("every product has a ready-made 1200x630 share image", async () => {
    for (const slug of SLUGS) {
      expect(bySlug(slug).ogImage, slug).toBe(`/images/og/${slug}.png`);
      const m = await sharp(path.join(ROOT, `public/images/og/${slug}.png`)).metadata();
      expect([m.width, m.height], slug).toEqual([1200, 630]);
    }
  });

  it("flavour glow colours: RED BURN #B8143E, GOLD #F5B400, CREATINE #4DA3FF", () => {
    const hex = (rgba: string) => "#" + rgba.match(/\d+/g)!.slice(0, 3).map((n) => Number(n).toString(16).padStart(2, "0")).join("").toUpperCase();
    expect(hex(bySlug("red-burn").glow)).toBe("#B8143E");
    expect(hex(bySlug("gold").glow)).toBe("#F5B400");
    expect(hex(bySlug("creatine").glow)).toBe("#4DA3FF");
  });
});
