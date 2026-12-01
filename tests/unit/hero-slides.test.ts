import { describe, expect, it } from "vitest";
import { applyCopy } from "../../config/apply-copy";
import { forbiddenWord } from "../../config/copy-rules";
import { products } from "../../config/products";
import { blankSlide, defaultSlides, LIMITS, sanitizeRecord, validateRecord, validHref } from "../../config/hero-slides";

const withCopy = (claims: boolean) => {
  const prev = process.env.COPY_CLAIMS;
  process.env.COPY_CLAIMS = claims ? "on" : "off";
  const out = defaultSlides(products.map((p) => applyCopy(p)));
  if (prev === undefined) delete process.env.COPY_CLAIMS;
  else process.env.COPY_CLAIMS = prev;
  return out;
};

describe("default slides", () => {
  for (const claims of [true, false])
    it(`three slides for RED BURN, GOLD, CREATINE with clean wording (claims ${claims ? "on" : "off"})`, () => {
      const s = withCopy(claims);
      expect(s.map((x) => x.buttonHref)).toEqual(["/products/red-burn", "/products/gold", "/products/creatine"]);
      expect(s.map((x) => x.buttonLabel)).toEqual(["SHOP RED BURN", "SHOP GOLD", "SHOP CREATINE"]);
      expect(s.map((x) => x.overlay)).toEqual(["red-burn", "gold", "creatine"]);
      for (const x of s) {
        expect(x.enabled).toBe(true);
        expect(x.text.length).toBeLessThanOrEqual(LIMITS.text);
        expect(validateRecord({ settings: { autoplay: true, seconds: 6, transition: "fade", arrows: true, dots: true }, slides: [x] })).toEqual([]);
      }
    });
  it("claims on says ENDURANCE / ENERGY AND FOCUS / STRENGTH", () => {
    expect(withCopy(true).map((x) => x.headline.split("\n")[1])).toEqual(["HONEY FOR ENDURANCE", "HONEY FOR ENERGY AND FOCUS", "HONEY FOR STRENGTH"]);
  });
});

describe("validation and sanitising", () => {
  it("forbidden words", () => {
    expect(forbiddenWord("RED BURN")).toBeNull();
    expect(forbiddenWord("burn fat")).toBe("burn");
    expect(forbiddenWord("only 3 left")).not.toBeNull();
  });
  it("links", () => {
    expect(validHref("/products/gold")).toBe(true);
    expect(validHref("/#shop")).toBe(true);
    expect(validHref("https://example.com/x")).toBe(true);
    expect(validHref("javascript:alert(1)")).toBe(false);
    expect(validHref("//evil.com")).toBe(false);
  });
  it("sanitize clamps numbers, trims headline to two lines and drops unknown media paths", () => {
    const r = sanitizeRecord({ settings: { seconds: 99, autoplay: false }, slides: [{ ...blankSlide(), headline: "A\nB\nC", tilt: 90, opacity: -4, bg: "https://evil/x.png", product: "/uploads/hero-1.mp4" }] });
    expect(r.settings.seconds).toBe(12);
    expect(r.settings.autoplay).toBe(false);
    expect(r.slides[0]).toMatchObject({ headline: "A\nB", tilt: 15, opacity: 0, bg: null, product: null });
  });
});
