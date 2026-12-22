import { findPhoto, type Product } from "./products";
import { forbiddenWord } from "./copy-rules";
import { MEDIA } from "./media";

/**
 * The homepage hero slideshow. The record lives in `pages_content` key `hero_slides` (edited at Admin > Storefront > Hero slideshow).
 * Until someone saves it the three default slides below are used (built at request time from the products and the copy system, so the
 * COPY_CLAIMS fallback wording follows automatically). Nothing is ever written to the database for the defaults, so a deploy can never
 * overwrite a slideshow somebody has edited. This file is pure (types, limits, defaults, validation); lib/hero-slides.ts reads the record.
 */
export const MAX_SLIDES = 8;

/**
 * "composed" = the page builds the slide from a background, a headline and a carton. "picture" = one finished image that already contains the words:
 * it is shown whole (never cropped), the headline is kept for screen readers and search engines only, and one button sits on top of it.
 */
export const LAYOUTS = ["composed", "picture"] as const;
export type Layout = (typeof LAYOUTS)[number];

/** Width / height of a picture, from what its path says (uploads carry their size; the single hero is registered in config/media.ts). */
export function pictureRatio(src: string | null, fallback: number): number {
  if (!src) return fallback;
  const up = src.match(/@(\d+)x(\d+)$/);
  if (up) return Number(up[1]) / Number(up[2]);
  const known = [MEDIA.heroMain.wide, MEDIA.heroMain.tall].find((m) => m.path === src);
  if (known) return known.width / known.height;
  return src.startsWith("/images/") ? 4 / 5 : fallback;
}

/**
 * The product box of every slide has the SAME shape, whatever the picture inside it is (width / height of the box): a cut-out is drawn inside it with
 * object-fit contain, anchored at the bottom centre, so every carton is exactly as tall as the box and every slide shows the same size. The carton box is a
 * little wider than the widest carton picture (RED BURN, 0.838), so no carton is limited by the width; the sachets box likewise (widest 1.30).
 */
export const HS_BOX = { carton: 0.86, sachets: 1.32 } as const;
export const LIMITS = { name: 40, headlineLine: 22, headlineLines: 2, text: 90, button: 24, pill: 40, href: 200 };

/** `color` tints the background, `tint` is the brighter shade used when the headline colour is "flavour" (readable on its own overlay). */
export const OVERLAYS = {
  "red-burn": { label: "RED BURN", color: "#B8143E", tint: "#FF7A93" },
  gold: { label: "GOLD", color: "#C98A00", tint: "#FFC93D" },
  creatine: { label: "CREATINE", color: "#2F7FD1", tint: "#8CC4FF" },
  dark: { label: "DARK", color: "#23201C", tint: "#DAFC69" },
} as const;
export type OverlayKey = keyof typeof OVERLAYS;
export const HEADLINE_COLORS = ["off-white", "acid", "flavour"] as const;
export type HeadlineColor = (typeof HEADLINE_COLORS)[number];
export const POSITIONS = ["left", "center", "right"] as const;
export type Position = (typeof POSITIONS)[number];

export type Slide = {
  id: string;
  /** Internal name, shown in the admin list only. */
  name: string;
  enabled: boolean;
  layout: Layout;
  /** Background image (an /uploads src, a built-in photo base path or a /media file), optional phone version (4:5), optional looping video + its poster. */
  bg: string | null;
  bgPhone: string | null;
  video: string | null;
  poster: string | null;
  overlay: OverlayKey;
  /** 0 to 100: how strongly the overlay colour covers the background. */
  opacity: number;
  /** One or two lines, separated by a newline. Uppercased on the page. */
  headline: string;
  headlineColor: HeadlineColor;
  /** The product image: an uploaded cut-out (transparent PNG/WebP) or a built-in photo (a rounded 4:5 scene). */
  product: string | null;
  productKind: "cutout" | "photo";
  productAlt: string;
  /** Optional second image (a sachet), drawn smaller and overlapping the product. */
  second: string | null;
  secondKind: "cutout" | "photo";
  position: Position;
  /** Where the background keeps its focus when it is cropped (percent from the left and from the top), on every screen size. */
  focal: { x: number; y: number };
  /** Degrees, -15 to 15. */
  tilt: number;
  /** Size of the product group in percent (80 to 120; 100 = the standard box, the same for every slide) and its shift in percent of its own size (-30 to 30). */
  scale: number;
  offsetX: number;
  offsetY: number;
  text: string;
  buttonLabel: string;
  buttonHref: string;
  /** Optional fact pill above the headline. */
  pill: string;
};

export type SlideshowSettings = { autoplay: boolean; seconds: number; transition: "fade" | "slide"; arrows: boolean; dots: boolean };
export type SlideshowRecord = { settings: SlideshowSettings; slides: Slide[] };

export const DEFAULT_SETTINGS: SlideshowSettings = { autoplay: true, seconds: 6, transition: "fade", arrows: true, dots: true };

export const newSlideId = () => `s${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-3)}`;

export const blankSlide = (over: Partial<Slide> = {}): Slide => ({
  id: newSlideId(), name: "New slide", enabled: false, layout: "composed", bg: null, bgPhone: null, video: null, poster: null, overlay: "dark", opacity: 60,
  headline: "", headlineColor: "off-white", product: null, productKind: "cutout", productAlt: "", second: null, secondKind: "cutout",
  position: "center", focal: { x: 50, y: 50 }, tilt: -8, scale: 100, offsetX: 0, offsetY: 0, text: "", buttonLabel: "", buttonHref: "/#shop", pill: "", ...over,
});

const DEFAULT_ORDER: { slug: string; overlay: OverlayKey; name: string; short: string }[] = [
  { slug: "red-burn", overlay: "red-burn", name: "RED BURN", short: "RED BURN" },
  { slug: "gold", overlay: "gold", name: "GOLD", short: "GOLD" },
  { slug: "creatine", overlay: "creatine", name: "CREATINE", short: "CREATINE" },
];

/** The three default slides, from the carton and sachet cut-outs and the approved copy of the active mode. A product without a carton photo is skipped. */
export function defaultSlides(products: Product[]): Slide[] {
  const out: Slide[] = [];
  DEFAULT_ORDER.forEach((d, i) => {
    const p = products.find((x) => x.slug === d.slug);
    const hero = p && (findPhoto(p, "carton-angle") ?? findPhoto(p, "carton"));
    if (!p || !hero) return;
    const sachet = findPhoto(p, "sachets");
    const tag = p.pageCopy?.tagline ?? p.descriptor.toUpperCase();
    const line = p.pageCopy?.moment.line ?? "";
    out.push(
      blankSlide({
        id: `default-${d.slug}`,
        name: d.name,
        enabled: true,
        overlay: d.overlay,
        opacity: 70,
        headline: `${d.short}\n${tag}`,
        headlineColor: "off-white",
        product: hero.src,
        productKind: "cutout",
        productAlt: hero.alt,
        second: sachet?.src ?? null,
        secondKind: "cutout",
        position: i === 1 ? "left" : "right",
        tilt: -8,
        text: line.length <= LIMITS.text ? line : line.slice(0, LIMITS.text - 1).replace(/\s+\S*$/, "") + ".",
        buttonLabel: `SHOP ${d.short}`,
        buttonHref: `/products/${d.slug}`,
      }),
    );
  });
  return out;
}

export const MAIN_SLIDE_ID = "hero-main";

/** The default home hero: the finished picture with "FUEL THE GRIND" inside it, one button to the lineup. */
export function mainSlide(): Slide {
  return blankSlide({
    id: MAIN_SLIDE_ID,
    name: "Fuel the grind",
    enabled: true,
    layout: "picture",
    bg: MEDIA.heroMain.wide.path,
    bgPhone: MEDIA.heroMain.tall.path,
    headline: "FUEL THE GRIND\nPERFORMANCE HONEY",
    productAlt: MEDIA.heroMain.alt,
    buttonLabel: "SHOP THE LINEUP",
    buttonHref: "/collections/the-lineup",
  });
}

/** A link target must be a site path, a #anchor on the home page or an https URL. */
export function validHref(h: string): boolean {
  if (h.length > LIMITS.href) return false;
  return /^\/(?!\/)[\w\-./#?=&%]*$/.test(h) || /^https:\/\/[^\s]+$/.test(h);
}

const clamp = (n: unknown, lo: number, hi: number, d: number) => (typeof n === "number" && Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : d);
const str = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\r/g, "").trim().slice(0, max) : "");
const src = (v: unknown): string | null => (typeof v === "string" && /^(\/uploads\/[0-9a-f-]{36}(@[\d-]+@\d+x\d+)?|\/uploads\/hero-[0-9a-f-]{36}\.(mp4|webm)|\/images\/[\w\-./]+|\/media\/[\w\-./]+)$/.test(v) ? v : null);

/** Cleans untrusted JSON into slides of the right shape (unknown fields dropped, numbers clamped). Used by the save action and when reading the record. */
export function sanitizeRecord(raw: unknown): SlideshowRecord {
  const r = (raw ?? {}) as { settings?: Partial<SlideshowSettings>; slides?: unknown };
  const s = r.settings ?? {};
  const settings: SlideshowSettings = {
    autoplay: s.autoplay !== false,
    seconds: clamp(s.seconds, 3, 12, 6),
    transition: s.transition === "slide" ? "slide" : "fade",
    arrows: s.arrows !== false,
    dots: s.dots !== false,
  };
  const list = Array.isArray(r.slides) ? (r.slides as Record<string, unknown>[]) : [];
  const slides = list.slice(0, MAX_SLIDES).map((x): Slide => {
    const lines = str(x.headline, 200).split("\n").map((l) => l.trim()).filter(Boolean).slice(0, LIMITS.headlineLines).map((l) => l.slice(0, LIMITS.headlineLine));
    return {
      id: /^[\w-]{3,40}$/.test(String(x.id)) ? String(x.id) : newSlideId(),
      name: str(x.name, LIMITS.name) || "Slide",
      enabled: x.enabled === true,
      layout: x.layout === "picture" ? "picture" : "composed",
      bg: src(x.bg), bgPhone: src(x.bgPhone), video: src(x.video), poster: src(x.poster),
      overlay: x.overlay && String(x.overlay) in OVERLAYS ? (x.overlay as OverlayKey) : "dark",
      opacity: clamp(x.opacity, 0, 100, 60),
      headline: lines.join("\n"),
      headlineColor: (HEADLINE_COLORS as readonly unknown[]).includes(x.headlineColor) ? (x.headlineColor as HeadlineColor) : "off-white",
      product: src(x.product), productKind: x.productKind === "photo" ? "photo" : "cutout", productAlt: str(x.productAlt, 140),
      second: src(x.second), secondKind: x.secondKind === "photo" ? "photo" : "cutout",
      position: (POSITIONS as readonly unknown[]).includes(x.position) ? (x.position as Position) : "center",
      focal: { x: clamp((x.focal as { x?: unknown } | undefined)?.x, 0, 100, 50), y: clamp((x.focal as { y?: unknown } | undefined)?.y, 0, 100, 50) },
      tilt: clamp(x.tilt, -15, 15, -8),
      scale: clamp(x.scale, 80, 120, 100),
      offsetX: clamp(x.offsetX, -30, 30, 0),
      offsetY: clamp(x.offsetY, -30, 30, 0),
      text: str(x.text, LIMITS.text),
      buttonLabel: str(x.buttonLabel, LIMITS.button),
      buttonHref: str(x.buttonHref, LIMITS.href) || "/#shop",
      pill: str(x.pill, LIMITS.pill),
    };
  });
  return { settings, slides };
}

/** Everything wrong with a slideshow, as sentences for the editor. Empty = it can be saved. */
export function validateRecord(rec: SlideshowRecord, rawCount = rec.slides.length): string[] {
  const errs: string[] = [];
  if (rawCount > MAX_SLIDES) errs.push(`At most ${MAX_SLIDES} slides.`);
  rec.slides.forEach((s, i) => {
    const n = `Slide ${i + 1} (${s.name})`;
    const words = [s.headline, s.text, s.buttonLabel, s.pill];
    for (const w of words) {
      const bad = w ? forbiddenWord(w) : null;
      if (bad) errs.push(`${n}: "${bad}" is not allowed in storefront wording (no medical claims, no offers or scarcity).`);
    }
    if (!validHref(s.buttonHref)) errs.push(`${n}: the button link must start with / or https://.`);
    if (s.enabled) {
      if (!s.headline) errs.push(`${n}: an enabled slide needs a headline.`);
      if (!s.buttonLabel) errs.push(`${n}: an enabled slide needs a button label.`);
      if (s.layout === "picture") {
        if (!s.bg && !s.bgPhone) errs.push(`${n}: a picture slide needs its picture.`);
      } else if (!s.product && !s.bg && !s.video) errs.push(`${n}: add a product image or a background.`);
    }
  });
  return errs;
}
