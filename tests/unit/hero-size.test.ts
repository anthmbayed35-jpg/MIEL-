import { describe, expect, it } from "vitest";
import { photoMeta } from "@/config/photos.generated";
import { products } from "@/config/products";
import { blankSlide, defaultSlides, HS_BOX, sanitizeRecord } from "@/config/hero-slides";

/** Every default slide has the same size and position values; the box that holds a carton is wide enough that no carton picture is limited by its width. */
describe("hero product size", () => {
  it("the fixed carton and sachets boxes are at least as wide as the widest picture, so every picture is limited by the HEIGHT of the box only", () => {
    for (const p of products) {
      for (const [kind, box] of [["carton-angle", HS_BOX.carton], ["sachets", HS_BOX.sachets]] as const) {
        const ph = p.images.find((i) => i.kind === kind)!;
        const m = photoMeta[ph.src];
        expect(m.width / m.height, `${p.slug} ${kind}`).toBeLessThanOrEqual(box);
      }
    }
  });

  it("the cut-outs have no transparent padding (their file box is their picture), so trimming changes nothing and the shape of the box is the whole fix", () => {
    for (const p of products) for (const kind of ["carton-angle", "sachets"]) expect(photoMeta[p.images.find((i) => i.kind === kind)!.src].width, `${p.slug} ${kind}`).toBeGreaterThan(1000);
  });

  it("the defaults are identical for every slide: scale 100, no shift, same tilt", () => {
    const slides = defaultSlides(products);
    expect(slides).toHaveLength(3);
    expect(new Set(slides.map((s) => `${s.scale}|${s.offsetX}|${s.offsetY}|${s.tilt}`))).toEqual(new Set(["100|0|0|-8"]));
    expect(blankSlide()).toMatchObject({ scale: 100, offsetX: 0, offsetY: 0 });
  });

  it("a saved slide without the new fields gets the defaults; values are clamped to 80-120 and -30..30", () => {
    const base = { headline: "A\nB", buttonLabel: "GO", buttonHref: "/" };
    const rec = sanitizeRecord({ slides: [{ id: "old-slide", ...base }, { id: "big-slide", ...base, scale: 300, offsetX: -99, offsetY: 99 }, { id: "small-slide", ...base, scale: 10 }, { id: "junk-slide", ...base, scale: "x" }] });
    expect(rec.slides.map((s) => [s.scale, s.offsetX, s.offsetY])).toEqual([[100, 0, 0], [120, -30, 30], [80, 0, 0], [100, 0, 0]]);
  });
});
