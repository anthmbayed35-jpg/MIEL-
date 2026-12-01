"use client";

import { useEffect, useState } from "react";
import { useSlideActive } from "./HeroSlideshow";

/**
 * The optional looping background video of a slide. Nothing is downloaded until it is needed: the element only exists while its slide is the
 * active one, after the first interaction on phones (or 1.5 s on larger screens), never with reduced motion or data saver. The slide's poster
 * image (a normal background photo) is underneath, so the video fades in over it and a missing or slow video never leaves a hole.
 */
export function SlideVideo({ src }: { src: string }) {
  const active = useSlideActive();
  const [go, setGo] = useState(false);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const nav = navigator as Navigator & { connection?: { saveData?: boolean } };
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || nav.connection?.saveData) return;
    const start = () => setGo(true);
    if (window.matchMedia("(min-width: 768px)").matches) {
      const t = window.setTimeout(start, 1500);
      return () => window.clearTimeout(t);
    }
    const evs = ["pointerdown", "keydown", "scroll", "touchstart"] as const;
    evs.forEach((e) => window.addEventListener(e, start, { once: true, passive: true }));
    return () => evs.forEach((e) => window.removeEventListener(e, start));
  }, []);

  if (!active || !go) return null;
  return (
     
    <video
      src={src}
      muted
      loop
      playsInline
      autoPlay
      preload="none"
      aria-hidden
      tabIndex={-1}
      onPlaying={() => setPlaying(true)}
      className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-500 ${playing ? "opacity-100" : "opacity-0"}`}
    />
  );
}
