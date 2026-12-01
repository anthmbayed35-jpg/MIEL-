import Link from "next/link";
import { OVERLAYS, type Slide } from "@/config/hero-slides";
import { Photo, photoSet, type PhotoSet } from "../Photo";
import { mediaSrcSet } from "@/lib/media-set";
import { SlideVideo } from "./SlideVideo";

const PRODUCT_SIZES = "(min-width: 768px) 560px, 66vw";

/** One <source> list for a background: AVIF/WebP at several widths for built-in photos and uploads, the plain file for /media files. */
function sources(src: string, media?: string) {
  const s: PhotoSet | null = photoSet(src);
  if (s) {
    return [
      <source key={`${src}-a`} media={media} type="image/avif" srcSet={s.avif} sizes="100vw" />,
      <source key={`${src}-w`} media={media} type="image/webp" srcSet={s.webp} sizes="100vw" />,
    ];
  }
  return [<source key={src} media={media} srcSet={mediaSrcSet(src) ?? src} sizes="100vw" />];
}

function Background({ slide, priority }: { slide: Slide; priority: boolean }) {
  const desk = slide.bg ?? slide.bgPhone;
  if (!desk) return null;
  const set = photoSet(desk);
  const fallback = set?.src ?? desk;
  return (
    <picture>
      {slide.bgPhone && slide.bg && sources(slide.bgPhone, "(max-width: 767px)")}
      {sources(desk)}
      { }
      <img
        src={fallback}
        alt=""
        width={set?.width}
        height={set?.height}
        sizes="100vw"
        loading={priority ? "eager" : "lazy"}
        decoding={priority ? "sync" : "async"}
        fetchPriority={priority ? "high" : "auto"}
        className="absolute inset-0 h-full w-full object-cover"
      />
    </picture>
  );
}

/** The product (or second) image: a cut-out floats with a drop shadow, a built-in photo is a rounded 4:5 scene card. */
function ratioOf(src: string, kind: "cutout" | "photo") {
  const set = photoSet(src);
  return kind === "photo" ? 4 / 5 : set?.width && set?.height ? set.width / set.height : 4 / 5;
}

function Cut({ src, kind, alt, priority, className, style }: { src: string; kind: "cutout" | "photo"; alt: string; priority?: boolean; className: string; style?: React.CSSProperties }) {
  const ratio = ratioOf(src, kind);
  return (
    <div className={`${kind === "photo" ? "tilt" : "hs-cutout"} ${className}`} style={{ aspectRatio: ratio, ...style }}>
      <Photo src={src} alt={alt} sizes={PRODUCT_SIZES} priority={priority} fit={kind === "photo" ? "cover" : "contain"} className="h-full w-full" />
    </div>
  );
}

/**
 * One slide: background (image or looping video, over a flavour-colour overlay), the giant two-line headline BEHIND the product, the large
 * tilted product (and an optional second sachet) overlapping the headline, a short line and the pill button at the bottom. Layers, back to
 * front: bg, overlay, headline (z10), product (z20), second image (z25), bottom text + button (z30).
 */
export function SlideView({ slide, index }: { slide: Slide; index: number }) {
  const first = index === 0;
  const ov = OVERLAYS[slide.overlay];
  const lines = slide.headline.split("\n");
  const Head = first ? "h1" : "h2";
  const color = slide.headlineColor === "acid" ? "#DAFC69" : slide.headlineColor === "flavour" ? ov.tint : "#F2EFE8";
  const pos = slide.position;
  const alt = slide.productAlt || `${lines[0] ?? "MIEL+"} pouch`;
  const base = `radial-gradient(120% 90% at 50% 15%, color-mix(in srgb, ${ov.color} 55%, #23201C) 0%, #23201C 78%)`;
  const side = pos === "left" ? "md:left-[10%] left-[6%]" : pos === "right" ? "md:right-[10%] right-[6%]" : "left-1/2 -translate-x-1/2";
  // on wide screens the text block sits on the empty side of the product
  const textSide = pos === "left" ? "md:right-[5%] md:items-end md:text-right" : "md:left-[5%] md:items-start md:text-left";

  return (
    <div className="absolute inset-0 overflow-hidden text-fg" style={{ background: base }}>
      <Background slide={slide} priority={first} />
      {slide.video && <SlideVideo src={slide.video} />}
      <div className="absolute inset-0" style={{ background: `color-mix(in srgb, ${ov.color} ${slide.opacity}%, transparent)` }} />
      <div className="absolute inset-0 bg-gradient-to-t from-[#14120f]/90 via-[#14120f]/10 to-[#14120f]/45" />

      {/* headline, behind the product */}
      <div className="absolute inset-x-0 top-[calc(var(--header-h,56px)+22px)] z-10 flex flex-col items-center px-4 text-center md:top-[calc(var(--header-h,56px)+32px)]">
        {slide.pill && <p className="mono mb-3 inline-flex min-h-10 items-center rounded-full border border-acid/60 bg-bg/50 px-3 !text-[13px] !tracking-[0.03em] sm:px-4 sm:!tracking-[0.12em]">{slide.pill}</p>}
        <Head className="display hs-head" style={{ color }}>
          {lines.map((l, k) => (
            <span key={k} className={`hs-line block hs-l${k}`} style={{ ["--n" as string]: l.length }}>
              {l}
            </span>
          ))}
        </Head>
      </div>

      {/* product, overlapping the headline */}
      {slide.product && (
        <div className={`hs-product absolute z-20 ${side}`} style={{ aspectRatio: ratioOf(slide.product, slide.productKind) }}>
          <Cut src={slide.product} kind={slide.productKind} alt={alt} priority={first} className="h-full w-full" style={{ ["--tilt" as string]: `${slide.tilt}deg` }} />
          {slide.second && (
            <Cut
              src={slide.second}
              kind={slide.secondKind}
              alt=""
              className="absolute -bottom-[3%] -left-[24%] z-[25] w-[46%]"
              style={{ ["--tilt" as string]: `${Math.round(slide.tilt * -1.5) || 10}deg` }}
            />
          )}
        </div>
      )}

      {/* bottom: short line + the pill button */}
      <div className={`absolute inset-x-5 bottom-[56px] z-30 flex flex-col items-center gap-3 text-center md:inset-x-auto md:bottom-[72px] md:max-w-[380px] ${textSide}`}>
        {slide.text && <p className="max-w-[34ch] text-[15px] leading-[1.4] text-[#E7E4DC] md:text-[18px]">{slide.text}</p>}
        {slide.buttonLabel && (
          <Link href={slide.buttonHref} className="btn" {...(/^https:/.test(slide.buttonHref) ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
            {slide.buttonLabel}
          </Link>
        )}
      </div>
    </div>
  );
}
