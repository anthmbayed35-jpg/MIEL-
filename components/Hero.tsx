import { preload } from "react-dom";
import { findPhoto, type Product } from "@/config/products";
import type { HeroContent } from "@/config/content";
import { FEATURED_SLUG } from "@/config/site";
import { copy } from "@/config/copy";
import type { HeroMedia as HeroMediaData } from "@/lib/media";
import { Blobs } from "./Blobs";
import { Fan } from "./Fan";
import { photoPreload } from "./Photo";
import { HeroMedia } from "./media/HeroMedia";
import { Parallax } from "./Parallax";

const HERO_SIZES = "(min-width: 1024px) 280px, 46vw";

/**
 * JOB: say what it is and who it is for in 3 seconds, then one pill button. Fills the first phone screen (the ticker peeks at the bottom edge).
 * Background: the hero loop video (or its poster, or a flat gradient). In front: a small fact pill (where other sites show ratings we show two
 * confirmed facts), FUEL THE GRIND on two lines, one supporting sentence, SHOP THE LINEUP, and the three pouches fanned together and tilted.
 * Desktop: text left, a large fan right.
 */
export function Hero({ products, hero, media }: { products: Product[]; hero: HeroContent; media: HeroMediaData }) {
  const c = copy();
  const product = products.find((p) => p.slug === FEATURED_SLUG) ?? products[0];
  const photo = product && findPhoto(product, "pouch-hero");

  // The ONLY preload on the site: the hero (LCP) image. With a poster it is the LCP (it fills the hero), otherwise the centre pouch of the fan.
  if (media.poster) {
    preload(media.poster, { as: "image", type: "image/webp", imageSrcSet: media.posterSet ?? undefined, imageSizes: media.posterSet ? "100vw" : undefined, fetchPriority: "high" });
  } else if (photo) {
    const pre = photoPreload(photo.src, HERO_SIZES);
    if (pre) preload(pre.href, { as: "image", type: "image/avif", imageSrcSet: pre.imageSrcSet, imageSizes: pre.imageSizes, fetchPriority: "high" });
  }

  return (
    <section id="top" className="relative isolate overflow-x-clip bg-[radial-gradient(120%_80%_at_50%_0%,#3a2f1a_0%,#23201C_70%)]">
      <HeroMedia mp4={media.mp4} webm={media.webm} poster={media.poster} posterSet={media.posterSet} fallback={null} />
      <Blobs float spots={[{ x: "-12%", y: "6%" }, { x: "55%", y: "20%", delay: -9 }]} />
      <div className="mx-auto grid min-h-[calc(100svh-var(--strip-h,40px)-56px)] max-w-[1280px] content-center gap-8 px-5 pb-10 pt-[calc(var(--header-h,56px)+36px)] md:px-8 lg:grid-cols-12 lg:items-center lg:gap-12 lg:pb-16">
        <div className="text-center lg:col-span-6 lg:text-left">
          <p className="mono inline-flex min-h-10 items-center rounded-full border border-acid/60 bg-bg/40 px-3 !text-[13px] !tracking-[0.03em] sm:px-4 sm:!tracking-[0.12em]">{c.heroPill}</p>
          <h1 className="display h-hero mt-4">
            {hero.headline1}
            <br />
            <span className="accent">{hero.headline2}</span>
          </h1>
          <p className="body-lg mx-auto mt-4 max-w-xl lg:mx-0">{hero.sub}</p>
          <div className="mt-6">
            <a href="#shop" className="btn">
              {c.hero.cta}
            </a>
          </div>
        </div>
        <div className="mx-auto w-full max-w-[460px] lg:col-span-6 lg:max-w-[600px] lg:justify-self-end">
          <Parallax>
            <Fan products={products} priority className="lg:scale-110" />
          </Parallax>
        </div>
      </div>
    </section>
  );
}
