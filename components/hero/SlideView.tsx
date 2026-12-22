import type { Slide } from "@/config/hero-slides";
import { mediaAvifSet, mediaSrcSet } from "@/lib/media-set";
import { photoSet } from "../Photo";
import type { Pic, PicSource, SlidePics } from "./pics";
import { SlideLayout } from "./SlideLayout";

const PRODUCT_SIZES = "(max-width: 639px) 80vw, (min-width: 768px) 560px, 66vw";

/** AVIF + WebP at the stored widths for built-in photos and admin uploads, the responsive copies (or the single file) for /media files. */
function sourcesFor(src: string, sizes: string, media?: string): PicSource[] {
  const s = photoSet(src);
  if (s)
    return [
      { type: "image/avif", srcSet: s.avif, sizes, media },
      { type: "image/webp", srcSet: s.webp, sizes, media },
    ];
  const avif = mediaAvifSet(src);
  return [...(avif ? [{ type: "image/avif", srcSet: avif, sizes, media }] : []), { srcSet: mediaSrcSet(src) ?? src, sizes, media }];
}

function pic(src: string, sizes: string): Pic {
  const s = photoSet(src);
  return { sources: sourcesFor(src, sizes), src: s?.src ?? src, width: s?.width, height: s?.height };
}

/** The background: the phone picture (4:5) below 640px when the slide has one, otherwise the desktop picture cropped around the slide's focal point. */
function background(slide: Slide): Pic | null {
  const usePoster = !!(slide.video && slide.poster);
  const desk = usePoster ? slide.poster : slide.bg ?? slide.bgPhone;
  if (!desk) return null;
  const phone = !usePoster && slide.bg ? slide.bgPhone : null;
  const s = photoSet(desk);
  return { sources: [...(phone ? sourcesFor(phone, "100vw", "(max-width: 1023px) and (orientation: portrait)") : []), ...sourcesFor(desk, "100vw")], src: s?.src ?? desk, width: s?.width, height: s?.height };
}

/** A picture slide: the whole image, the phone version (4:5) below 768px and the wide one from there up. */
function artwork(slide: Slide): Pic | null {
  const desk = slide.bg ?? slide.bgPhone;
  if (!desk) return null;
  const phone = slide.bg ? slide.bgPhone : null;
  const s = photoSet(desk);
  return { sources: [...(phone ? sourcesFor(phone, "100vw", "(max-width: 767px)") : []), ...sourcesFor(desk, "100vw")], src: s?.src ?? desk, width: s?.width, height: s?.height };
}

/** Server side of one slide: resolves the pictures (sizes, formats, the right file per screen) and hands them to the shared layout. */
export function SlideView({ slide, index }: { slide: Slide; index: number }) {
  const pics: SlidePics = {
    bg: slide.layout === "picture" ? artwork(slide) : background(slide),
    product: slide.layout !== "picture" && slide.product ? pic(slide.product, PRODUCT_SIZES) : null,
    second: slide.layout !== "picture" && slide.second ? pic(slide.second, "(max-width: 639px) 40vw, 260px") : null,
  };
  return <SlideLayout slide={slide} pics={pics} index={index} heading={index === 0 ? "h1" : "h2"} />;
}
