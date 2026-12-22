import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { allSlots, LIFESTYLE_COUNT, MEDIA } from "../../config/media";
import { products } from "../../config/products";
import { closingMedia, groupScene, heroMedia, lifestyleFor, slideFor } from "../../lib/media";

const DOC = path.resolve(__dirname, "../../docs/MEDIA.md");

/** A throwaway working directory with an (optionally filled) public/media folder, so the resolver sees exactly these files. */
function withFiles(files: string[]) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "miel-media-"));
  for (const f of files) {
    fs.mkdirSync(path.dirname(path.join(dir, "public", f)), { recursive: true });
    fs.writeFileSync(path.join(dir, "public", f), "x");
  }
  vi.spyOn(process, "cwd").mockReturnValue(dir);
  return dir;
}
afterEach(() => vi.restoreAllMocks());

describe("media slots fall back to the existing photos", () => {
  const gold = products.find((p) => p.slug === "gold")!;

  it("with no media files nothing is missing: lifestyle uses the gallery scenes, the hero and the closing band show their glow background only", () => {
    withFiles([]);
    const h = heroMedia(products);
    expect(h).toMatchObject({ mp4: null, webm: null, poster: null, fallback: null });
    const l = lifestyleFor(gold);
    expect(l).toHaveLength(LIFESTYLE_COUNT);
    for (const x of l) {
      expect(x.tall.kind).toBe("photo");
      expect(x.wide.kind).toBe("photo");
    }
    expect(l[0].tall.kind === "photo" && l[0].tall.photo.kind).toBe("extra"); // a gallery scene, never a cut-out
    expect(slideFor(gold)).toBeNull();
    expect(groupScene()).toEqual({ wide: null, og: null, cutout: null });
    expect(closingMedia(products)).toBeNull();
  });

  it("the slideshow backgrounds and the lineup group scene are found when their files exist, and one ratio stands in for the other", () => {
    withFiles(["/media/slides/slide-gold-16x9.webp", "/media/slides/slide-creatine-4x5.webp", "/media/slides/slide-creatine-16x9.webp", "/media/products/lineup-group-og.jpg"]);
    const s = slideFor(gold)!;
    expect(s.wide).toMatchObject({ kind: "file", slot: { path: "/media/slides/slide-gold-16x9.webp" } });
    expect(s.tall).toMatchObject({ kind: "file", slot: { path: "/media/slides/slide-gold-16x9.webp" } }); // only the 16:9 was supplied
    expect(slideFor(products.find((p) => p.slug === "red-burn")!)).toBeNull();
    expect(groupScene().og?.path).toBe("/media/products/lineup-group-og.jpg");
    expect(groupScene().wide).toBeNull();
  });

  it("supplied files are used, and a slot with only one ratio uses it for both", () => {
    withFiles(["/media/hero/hero-loop.mp4", "/media/hero/hero-poster.webp", "/media/lifestyle/gold-1-4x5.webp", "/media/lifestyle/gold-2-16x9.webp", "/media/cta/closing-cta-16x9.webp"]);
    const h = heroMedia(products);
    expect(h.mp4).toBe("/media/hero/hero-loop.mp4");
    expect(h.poster).toBe("/media/hero/hero-poster.webp");
    expect(h.webm).toBeNull();
    expect(h.fallback).toBeNull();
    const l = lifestyleFor(gold);
    expect(l[0].tall).toMatchObject({ kind: "file" });
    expect(l[0].wide).toMatchObject({ kind: "file" }); // only the 4:5 was supplied: reused for the wide slot
    expect(l[1].tall).toMatchObject({ kind: "file" });
    expect(l[2].tall.kind).toBe("photo"); // nothing supplied for number 3
    expect(closingMedia(products)?.tall).toMatchObject({ kind: "file" });
  });
});

describe("docs/MEDIA.md", () => {
  it("lists exactly the slots in config/media.ts (regenerate with UPDATE_MEDIA_DOC=1)", () => {
    const rows = allSlots().map((s) => `| \`public${s.path}\` | ${s.width} x ${s.height} | ${s.ratio} | ${s.note} |`);
    const md = [
      "# Media to supply",
      "",
      "Generated from `config/media.ts` (do not edit here; run `UPDATE_MEDIA_DOC=1 npx vitest run tests/unit/media.test.ts`).",
      "",
      "## The home hero picture",
      "",
      "`hero-main-16x9.webp` (desktop) and `hero-main-4x5.webp` (phones) are the one home hero: finished pictures that contain the headline and the cartons, shown whole and never cropped. Alt text (the default, editable in Admin > Storefront > Hero slideshow):",
      "",
      `> ${MEDIA.heroMain.alt}`,
      "",
      "## Slots",
      "",
      "Put the file at that path in the repository (`public/media/...`) and deploy; the page picks it up with no code change. A running server also serves a file added to its `public/media` folder within about 20 seconds (`app/media/[...path]/route.ts`, with Range support for video). A missing file falls back to the existing gallery scenes, so nothing looks broken. Export web-ready files: lifestyle and background images as `.webp`, the loop as H.264 `.mp4` without an audio track.",
      "",
      "Lifestyle and background media are decorative (empty alt text); the text on the page carries the meaning. Do not put packaging, prices or text inside these images (the home hero above is the exception). Keep them dark enough for white text.",
      "",
      "| File | Pixels | Ratio | Notes |",
      "|---|---|---|---|",
      ...rows,
      "",
      "After replacing the hero poster run `npm run media:sizes`: it makes `hero-poster-640.webp` and `hero-poster-1024.webp`, the smaller copies phones and tablets download (the LCP image). They are optional; the 1920 px poster is used when they are missing.",
      "",
      "## Social proof media (optional)",
      "",
      "Athlete videos, expert and founder photos and \"trusted by\" logos go in `public/media/proof/` and are named in `config/social-proof.ts`. Those sections are hidden until real, approved entries exist.",
      "",
      "Per flavour (`gold`, `red-burn`, `creatine`): three lifestyle images, each in 4:5 (phones, cards) and 16:9 (wide panels). If you supply only one ratio of a pair it is used for both.",
      "",
      "## Carton packaging images",
      "",
      "The packaging is a 12-sachet carton (portrait box, 90 x 130 x 62 mm) with matte black stick-pack sachets. Product photos go through the pipeline, not the media slots: originals (web-sized `.webp`, cut-outs with a transparent background) in `assets-src/<slug>/`, named `<slug>-carton-front`, `<slug>-carton-angle`, `<slug>-sachets` and `<slug>-gallery-1|2|3`, then `npm run images` (AVIF + WebP at 480/768/1080, cut-outs also 1600, blur placeholders, the 1200x630 share images) and list them in `config/products.ts`. The slideshow backgrounds (`public/media/slides`) and the lineup group scene (`public/media/products`) are media slots, listed above; run `npm run media:sizes` after replacing them. Raw files from the designer go in `media-incoming/` (git-ignored, never committed).",
      "",
      "| Image | Size | Notes |",
      "|---|---|---|",
      "| Cut-outs (carton front, carton angle, sachets, group) | max 2000 px tall, under 300 KB | transparent webp; the original PNG only if the webp looks worse |",
      "| Gallery 1, 2, 3 | 1080 x 1350, under 250 KB | 4:5 scenes; gallery-3 is the sachet macro |",
      "| Slideshow background | 1920 x 1080 (16:9) and 1080 x 1350 (4:5) | under 300 KB / 250 KB, no packaging in it |",
      "| Lineup group scene | 1920 x 1080, under 300 KB, plus 1200 x 630 jpg | collection banner and og:image / twitter:image |",
      "",
      "### Checking a packaging image before it is installed",
      "",
      "Open every image and compare the printed text with the lists below. **The square brackets are part of the approved packaging** and are correct; so is the \"TEAR TO OPEN\" label on a closed box.",
      "",
      "| Carton | Text on the front (all must be present and spelled exactly) |",
      "|---|---|",
      "| RED BURN | MIEL+ logo, 12 SACHETS badge, 22 G EACH, RED BURN, ENDURANCE HONEY, CAFFEINE-FREE, BUILT FOR THE LONG PUSH., BEETROOT · RAW HONEY · SEA SALT, NET WT [264 G], HALAL CERTIFIED, TEAR TO OPEN |",
      "| GOLD | MIEL+ logo, 12 SACHETS badge, 21 G EACH, GOLD, ENERGY HONEY, 150 MG CAFFEINE, TAKE IT BEFORE THE WORK., VANILLA · RAW HONEY · SEA SALT, NET WT [252 G], HALAL CERTIFIED, TEAR TO OPEN |",
      "| CREATINE | MIEL+ logo, 12 SACHETS badge, 20 G EACH, CREATINE, STRENGTH HONEY, 5 G CREATINE, CAFFEINE-FREE, ONE SACHET. EVERY DAY., MICRONIZED CREATINE · RAW HONEY, NET WT [240 G], HALAL CERTIFIED, TEAR TO OPEN |",
      "",
      "Side panels read `[12] x 22 G` (RED BURN), `[12] x 21 G` (GOLD) and `[12] x 20 G` (CREATINE). Sachets are matte black with the M+ logo, a HALAL badge, the flavour name, a coloured band with the ingredients and NET WT 22 G / 21 G / 20 G.",
      "",
      "Reject an image that has garbled, misspelled or mirrored text, wrong colours, shiny foil sachets, a pomegranate, or golden honey in a RED BURN image (RED BURN honey is red because of the beetroot). RED BURN contains: Raw Honey, Beetroot Powder, Potassium Citrate, Sea Salt, Citric Acid.",
      "",
    ].join("\n");
    if (process.env.UPDATE_MEDIA_DOC) fs.writeFileSync(DOC, md);
    expect(fs.existsSync(DOC), "run UPDATE_MEDIA_DOC=1 once to create docs/MEDIA.md").toBe(true);
    expect(fs.readFileSync(DOC, "utf8").split("\r\n").join("\n")).toBe(md);
    expect(allSlots()).toHaveLength(2 + 3 + 3 * LIFESTYLE_COUNT * 2 + 3 * 2 + 3 + 2);
  });
});
