import { preload } from "react-dom";
import type { Slide, SlideshowSettings } from "@/config/hero-slides";
import { mediaAvifSet, mediaSrcSet } from "@/lib/media-set";
import { photoPreload } from "./Photo";
import { HeroSlideshow } from "./hero/HeroSlideshow";
import { SlideView } from "./hero/SlideView";

/** Preloads the LCP image of the first slide: its background when it has one (phone and desktop versions by media query), else its product image. */
function preloadFirst(s: Slide) {
  const one = (src: string, sizes: string, media?: string) => {
    const pre = photoPreload(src, sizes);
    if (pre) preload(pre.href, { as: "image", type: "image/avif", imageSrcSet: pre.imageSrcSet, imageSizes: pre.imageSizes, fetchPriority: "high", media });
    else if (src.startsWith("/media/")) {
      const avif = mediaAvifSet(src);
      const set = avif ?? mediaSrcSet(src);
      preload(src, { as: "image", fetchPriority: "high", media, ...(avif ? { type: "image/avif" } : {}), ...(set ? { imageSrcSet: set, imageSizes: sizes } : {}) });
    }
  };
  if (s.layout === "picture") {
    if (s.bg && s.bgPhone) {
      one(s.bgPhone, "100vw", "(max-width: 767px)");
      one(s.bg, "100vw", "(min-width: 768px)");
    } else if (s.bg || s.bgPhone) one((s.bg ?? s.bgPhone)!, "100vw");
  } else if (s.bg || s.bgPhone) {
    if (s.bg && s.bgPhone) {
      one(s.bgPhone, "100vw", "(max-width: 1023px) and (orientation: portrait)");
      one(s.bg, "100vw", "(min-width: 1024px), (orientation: landscape)");
    } else one((s.bg ?? s.bgPhone)!, "100vw");
  } else if (s.product) one(s.product, "(min-width: 768px) 560px, 66vw");
}

/**
 * JOB: the first thing on the page. A full-bleed slideshow (config/hero-slides.ts, edited at Admin > Storefront > Hero slideshow): a giant
 * headline behind a large tilted carton, a pill button, round arrows. The first slide is the LCP (preloaded, eager, high priority); the other
 * slides load only when they come near. This is the ONLY explicit preload on the site.
 */
export function Hero({ slides, settings }: { slides: Slide[]; settings: SlideshowSettings }) {
  if (!slides.length) return null;
  preloadFirst(slides[0]);
  return (
    <HeroSlideshow
      items={slides.map((s, k) => ({ id: s.id, label: s.headline.split("\n")[0] || s.name, node: <SlideView slide={s} index={k} />, art: s.layout === "picture" }))}
      autoplay={settings.autoplay}
      seconds={settings.seconds}
      transition={settings.transition}
      arrows={settings.arrows}
      dots={settings.dots}
    />
  );
}
