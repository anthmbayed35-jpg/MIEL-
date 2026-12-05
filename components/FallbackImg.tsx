"use client";

import { useEffect, useRef, useState } from "react";

export type FallbackSource = { type?: string; srcSet: string; sizes?: string; media?: string };

/** Adds a cache-busting query to a URL or to every URL of a srcset (the one retry must not be answered from a cached failure). */
const bust = (v: string, n: number) => (n ? v.replace(/(\.(?:avif|webp|jpe?g|png))(?=\s|,|$)/g, `$1?r=${n}`) : v);

/**
 * The one <img> every product, slide, menu and cart picture goes through, so a picture can never show as a broken-image icon or as its raw alt text:
 *  - while it loads: a dark placeholder fills the box (the parent sets the aspect ratio);
 *  - if it fails: one automatic retry (new request, cache-busted);
 *  - if it fails again: a neutral dark panel with the product name (`name`). A decorative picture (alt="") just leaves the dark panel, with no text.
 * The server renders the plain <picture>/<img> (so the LCP image is in the HTML and preloadable); the checks start after hydration, and an image that
 * had already failed before hydration is detected from `complete` and `naturalWidth`.
 */
export function FallbackImg({
  sources = [],
  src,
  alt,
  name,
  width,
  height,
  sizes,
  loading,
  decoding = "async",
  fetchPriority,
  className = "",
  style,
}: {
  sources?: FallbackSource[];
  src: string;
  alt: string;
  /** What the neutral panel says when the picture cannot be shown: the product name. Empty = the panel stays blank. */
  name?: string;
  width?: number;
  height?: number;
  sizes?: string;
  loading?: "eager" | "lazy";
  decoding?: "async" | "sync" | "auto";
  fetchPriority?: "high" | "low" | "auto";
  className?: string;
  style?: React.CSSProperties;
}) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<"loading" | "ok" | "failed">("loading");
  const img = useRef<HTMLImageElement>(null);

  const onFail = () => {
    if (attempt < 1) {
      setState("loading");
      setAttempt(1);
    } else setState("failed");
  };

  useEffect(() => {
    const el = img.current;
    if (!el || state === "failed") return;
    if (el.complete) {
      if (el.naturalWidth > 0) setState("ok");
      else if (el.currentSrc || el.getAttribute("src")) onFail(); // failed before React attached the handler
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt, state]);

  if (state === "failed") {
    return (
      <span data-img-failed="1" role={alt ? "img" : undefined} aria-label={alt || undefined} aria-hidden={alt ? undefined : true} className="absolute inset-0 flex items-center justify-center bg-[#1c1a17] p-2 text-center">
        {alt && name ? <span className="mono !text-body !text-[13px] opacity-80">{name}</span> : null}
      </span>
    );
  }
  return (
    <>
      {state === "loading" && <span aria-hidden data-img-loading="1" className="absolute inset-0 bg-[#1c1a17]" />}
      <picture key={attempt}>
        {sources.map((s, i) => (
          <source key={i} media={s.media} type={s.type} srcSet={bust(s.srcSet, attempt)} sizes={s.sizes} />
        ))}
        { }
        <img
          ref={img}
          src={bust(src, attempt)}
          alt={alt}
          width={width}
          height={height}
          sizes={sizes}
          loading={loading}
          decoding={decoding}
          fetchPriority={fetchPriority}
          className={className}
          style={style}
          onLoad={() => setState("ok")}
          onError={onFail}
        />
      </picture>
    </>
  );
}
