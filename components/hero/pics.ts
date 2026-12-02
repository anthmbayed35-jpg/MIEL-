/** A picture ready to render: the <source> list (AVIF/WebP at several widths, phone and desktop versions by media query), the fallback file and its size. */
export type PicSource = { type?: string; srcSet: string; media?: string; sizes?: string };
export type Pic = { sources: PicSource[]; src: string; width?: number; height?: number };
/** The three pictures of a slide (any may be missing). */
export type SlidePics = { bg: Pic | null; product: Pic | null; second: Pic | null };
