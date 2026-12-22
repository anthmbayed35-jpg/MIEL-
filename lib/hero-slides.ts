import "server-only";
import type { Product } from "@/config/products";
import { defaultSlides, DEFAULT_SETTINGS, mainSlide, type Slide, type SlideshowRecord, type SlideshowSettings } from "@/config/hero-slides";
import { slideFor } from "./media";

/**
 * The slideshow as the page shows it. Until the admin saves a slideshow (catalog.heroSlides is null) the single picture slide is used, and the three
 * product slides are listed in the editor switched off;
 * the defaults are built at request time from the products and the active copy mode, are never written to the database, and so can never
 * replace a slideshow somebody edited. Backgrounds of the defaults are the supplied slideshow backgrounds (public/media/slides) when those files exist.
 */
export function defaultsWithMedia(products: Product[]): Slide[] {
  return [mainSlide(), ...productSlides(products)];
}

/** The three product slides, kept for the editor (switched off) so they can be restored with one tick. */
function productSlides(products: Product[]): Slide[] {
  return defaultSlides(products).map((s) => {
    const p = products.find((x) => `default-${x.slug}` === s.id);
    const l = p ? slideFor(p) : null;
    return {
      ...s,
      enabled: false,
      bg: l?.wide.kind === "file" ? l.wide.slot.path : null,
      bgPhone: l?.tall.kind === "file" ? l.tall.slot.path : null,
    };
  });
}

/** What the admin editor starts from: the saved record, or the defaults when nothing was saved yet. */
export function editorRecord(saved: SlideshowRecord | null, products: Product[]): SlideshowRecord {
  return saved ?? { settings: DEFAULT_SETTINGS, slides: defaultsWithMedia(products) };
}

/** What the storefront shows: the enabled slides of the saved record; with none enabled (or no record) the defaults. */
export function storefrontSlides(saved: SlideshowRecord | null, products: Product[]): { settings: SlideshowSettings; slides: Slide[] } {
  const settings = saved?.settings ?? DEFAULT_SETTINGS;
  const on = saved?.slides.filter((s) => s.enabled) ?? [];
  return { settings, slides: on.length ? on : [mainSlide()] };
}
