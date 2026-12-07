import Link from "next/link";
import { HS_BOX, OVERLAYS, type Slide } from "@/config/hero-slides";
import { FallbackImg } from "../FallbackImg";
import { SlideVideo } from "./SlideVideo";
import type { Pic, SlidePics } from "./pics";

/** One responsive picture. `priority` = eager and high fetch priority (the first slide's LCP image only). */
function PicEl({ pic, alt, name, className, priority = false, style }: { pic: Pic; alt: string; name?: string; className: string; priority?: boolean; style?: React.CSSProperties }) {
  return (
    <FallbackImg
      sources={pic.sources}
      src={pic.src}
      alt={alt}
      name={name}
      width={pic.width}
      height={pic.height}
      loading={priority ? "eager" : "lazy"}
      decoding={priority ? "sync" : "async"}
      fetchPriority={priority ? "high" : "auto"}
      className={className}
      style={style}
    />
  );
}

/** The shape of a product box: scenes are 4:5, every cut-out gets the same fixed box (config/hero-slides.ts HS_BOX), never its own picture's shape. */
const boxRatio = (kind: "cutout" | "photo", cutout: number) => (kind === "photo" ? 4 / 5 : cutout);

/**
 * One slide, drawn the same way on the storefront (server resolved pictures: components/hero/SlideView.tsx) and in the admin previews (browser
 * resolved pictures). Layers, back to front: background (focal point decides what a crop keeps), colour tint, scrim, then the layout:
 * headline, product (carton + optional sachets) and bottom text + button. The CSS in app/globals.css arranges them: overlapping on desktop,
 * a stacked column on phones (the carton never behind text), two columns on landscape phones.
 */
export function SlideLayout({ slide, pics, index, heading = "h2", eager = false }: { slide: Slide; pics: SlidePics; index: number; heading?: "h1" | "h2" | "p"; eager?: boolean }) {
  const first = index === 0 || eager; // eager: the admin previews load every picture at once (they sit in iframes that are not scrolled into view)
  const ov = OVERLAYS[slide.overlay];
  const lines = slide.headline.split("\n").filter(Boolean);
  const Head = heading;
  const color = slide.headlineColor === "acid" ? "#DAFC69" : slide.headlineColor === "flavour" ? ov.tint : "#F2EFE8";
  const alt = slide.productAlt || `${lines[0] ?? "MIEL+"} carton`;
  const base = `radial-gradient(120% 90% at 50% 15%, color-mix(in srgb, ${ov.color} 55%, #23201C) 0%, #23201C 78%)`;
  const r = boxRatio(slide.productKind, HS_BOX.carton);
  const r2 = boxRatio(slide.secondKind, HS_BOX.sachets);
  return (
    <div className="hs-root" style={{ background: base }}>
      {pics.bg && <PicEl pic={pics.bg} alt="" priority={first} className="hs-bg" style={{ objectPosition: `${slide.focal.x}% ${slide.focal.y}%` }} />}
      {slide.video && <SlideVideo src={slide.video} />}
      <div className="hs-tint" style={{ background: `color-mix(in srgb, ${ov.color} ${slide.opacity}%, transparent)` }} />
      <div className="hs-scrim" />
      <div className="hs-layout">
        <div className="hs-headwrap">
          {slide.pill && <p className="mono hs-pill">{slide.pill}</p>}
          <Head className="display hs-head" style={{ color }}>
            {lines.map((l, k) => (
              <span key={k} className={`hs-line block hs-l${k}`} style={{ ["--n" as string]: l.length }}>
                {l}
              </span>
            ))}
          </Head>
        </div>
        {pics.product && (
          <div className={`hs-product hs-pos-${slide.position}`} style={{ ["--r" as string]: r, ["--hs-s" as string]: slide.scale / 100, ["--hs-x" as string]: `${slide.offsetX}%`, ["--hs-y" as string]: `${slide.offsetY}%` }}>
            <div className="hs-pouch">
              <div className={`hs-main ${slide.productKind === "photo" ? "tilt" : "hs-cutout"}`} style={{ ["--tilt" as string]: `${slide.tilt}deg` }}>
                <PicEl pic={pics.product} alt={alt} name={lines[0]} priority={first} className={`hs-pic ${slide.productKind === "photo" ? "hs-fit-cover" : "hs-fit-contain"}`} />
              </div>
              {pics.second && (
                <div className={`hs-second ${slide.secondKind === "photo" ? "tilt" : "hs-cutout"}`} style={{ ["--tilt" as string]: `${Math.round(slide.tilt * -1.5) || 10}deg`, ["--r2" as string]: r2 }}>
                  <PicEl pic={pics.second} alt="" className={`hs-pic ${slide.secondKind === "photo" ? "hs-fit-cover" : "hs-fit-contain"}`} />
                </div>
              )}
            </div>
          </div>
        )}
        <div className={`hs-bottom ${slide.position === "left" ? "hs-text-right" : ""}`}>
          {slide.text && <p>{slide.text}</p>}
          {slide.buttonLabel && (
            <Link href={slide.buttonHref} className="btn" {...(/^https:/.test(slide.buttonHref) ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
              {slide.buttonLabel}
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
