"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { liveMotion } from "@/lib/motion-level";

/** True for the slide on screen. Slide parts that must not run while hidden (the background video) read it. */
const ActiveSlide = createContext(false);
export const useSlideActive = () => useContext(ActiveSlide);

export type SlideItem = { id: string; label: string; node: React.ReactNode; art?: boolean };

/**
 * The hero slideshow shell: state, autoplay, swipe, keyboard, arrows, dots with a progress fill and the pause button. The slides themselves
 * are server-rendered (`SlideView`) and arrive as nodes, so none of the photo data reaches the browser bundle.
 *
 * Rules: one slide = no arrows, dots or autoplay. Autoplay never runs under prefers-reduced-motion. It pauses on mouse hover, keyboard
 * focus, touch, a hidden tab, when the hero is off screen and with the pause button. The timer is the CSS progress animation of the active
 * dot (its animationend moves on), so pausing is just animation-play-state. Only slides near the active one are laid out (display none
 * otherwise), so their images do not load before they are needed.
 */
export function HeroSlideshow({ items, autoplay, seconds, transition, arrows, dots }: { items: SlideItem[]; autoplay: boolean; seconds: number; transition: "fade" | "slide"; arrows: boolean; dots: boolean }) {
  const n = items.length;
  const multi = n > 1;
  const [i, setI] = useState(0);
  const [near, setNear] = useState<number[]>([0]);
  const [live, setLive] = useState(false); // hydrated and motion allowed
  const [hold, setHold] = useState({ hover: false, focus: false, touch: false, hidden: false, off: false });
  const [userPaused, setUserPaused] = useState(false);
  const [moved, setMoved] = useState(false); // the words animate on slide changes, never on the first paint
  const root = useRef<HTMLElement>(null);
  const touchTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const down = useRef<{ x: number; y: number; ok: boolean } | null>(null);
  const swiped = useRef(false); // a mouse swipe over a picture link must not also follow it

  const go = useCallback(
    (to: number) => {
      const t = ((to % n) + n) % n;
      setMoved(true);
      setI(t);
      setNear((c) => [...new Set([...c, t, (t + 1) % n])]);
    },
    [n],
  );

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setLive(liveMotion() !== "off"); // off = reduced motion, or animations switched off in the admin
    sync();
    reduced.addEventListener("change", sync);
    const warm = window.setTimeout(() => setNear((c) => [...new Set([...c, 1 % n])]), 1500); // the next slide's images, once the first paint is done
    const vis = () => setHold((h) => ({ ...h, hidden: document.hidden }));
    document.addEventListener("visibilitychange", vis);
    const io = root.current ? new IntersectionObserver(([e]) => setHold((h) => ({ ...h, off: !e.isIntersecting })), { threshold: 0.25 }) : null;
    if (root.current) io?.observe(root.current);
    return () => {
      reduced.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", vis);
      window.clearTimeout(warm);
      io?.disconnect();
    };
  }, [n]);

  const auto = multi && autoplay && live;
  const paused = userPaused || hold.hover || hold.focus || hold.touch || hold.hidden || hold.off;
  const btn = "hs-btn inline-flex h-12 w-12 items-center justify-center rounded-full border border-white/25 text-fg hover:border-acid hover:text-acid";

  return (
    <section
      ref={root}
      id="top"
      role="region"
      aria-roledescription={multi ? "carousel" : undefined}
      data-art={!multi && items[0]?.art ? "" : undefined}
      onClickCapture={(e) => {
        if (!swiped.current) return;
        swiped.current = false;
        e.preventDefault();
        e.stopPropagation();
      }}
      aria-label="MIEL+ flavours"
      className="hs"
      data-mode={transition}
      data-live={live ? "" : undefined}
      data-moved={moved ? "" : undefined}
      data-paused={paused ? "" : undefined}
      style={{ ["--a" as string]: i, ["--hs-secs" as string]: `${seconds}s` }}
      onKeyDown={(e) => {
        if (!multi) return;
        if (e.key === "ArrowRight") go(i + 1);
        else if (e.key === "ArrowLeft") go(i - 1);
      }}
      onPointerEnter={(e) => e.pointerType === "mouse" && setHold((h) => ({ ...h, hover: true }))}
      onPointerLeave={(e) => e.pointerType === "mouse" && setHold((h) => ({ ...h, hover: false }))}
      onFocus={(e) => { if (e.target.matches(":focus-visible")) setHold((h) => ({ ...h, focus: true })); }}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setHold((h) => ({ ...h, focus: false })); }}
      onPointerDown={(e) => {
        swiped.current = false;
        down.current = { x: e.clientX, y: e.clientY, ok: !(e.target as HTMLElement).closest("a:not([data-slide-link]),button") };
        if (e.pointerType === "touch") {
          window.clearTimeout(touchTimer.current);
          setHold((h) => ({ ...h, touch: true }));
        }
      }}
      onPointerUp={(e) => {
        const d = down.current;
        down.current = null;
        if (e.pointerType === "touch") {
          window.clearTimeout(touchTimer.current);
          touchTimer.current = setTimeout(() => setHold((h) => ({ ...h, touch: false })), 3000);
        }
        if (!multi || !d?.ok) return;
        const dx = e.clientX - d.x;
        const dy = e.clientY - d.y;
        if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) {
          swiped.current = e.pointerType === "mouse";
          go(i + (dx < 0 ? 1 : -1));
        }
      }}
      onPointerCancel={() => { down.current = null; }}
    >
      <div className="hs-stage" aria-live={auto && !paused ? "off" : "polite"}>
        {items.map((it, k) => (
          <div
            key={it.id}
            className="hs-slide"
            data-active={k === i ? "" : undefined}
            data-near={near.includes(k) ? "" : undefined}
            style={{ ["--i" as string]: k }}
            role="group"
            aria-roledescription="slide"
            aria-label={`${k + 1} of ${n}: ${it.label}`}
            aria-hidden={k !== i}
            inert={k !== i}
          >
            <ActiveSlide.Provider value={k === i}>{it.node}</ActiveSlide.Provider>
          </div>
        ))}
      </div>

      {multi && arrows && (
        <>
          <button type="button" className="hs-arrow hs-arrow-l" aria-label="Previous slide" onClick={() => go(i - 1)}>
            <span>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m15 5-7 7 7 7" /></svg>
            </span>
          </button>
          <button type="button" className="hs-arrow hs-arrow-r" aria-label="Next slide" onClick={() => go(i + 1)}>
            <span>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m9 5 7 7-7 7" /></svg>
            </span>
          </button>
        </>
      )}

      {multi && (dots || auto) && (
        <div className="absolute inset-x-0 bottom-0 z-30 flex h-12 items-center justify-center gap-2 px-16">
          {dots &&
            items.map((it, k) => (
              <button key={it.id} type="button" className="group flex h-12 min-w-12 items-center justify-center" aria-label={`Go to slide ${k + 1}: ${it.label}`} aria-current={k === i ? "true" : undefined} onClick={() => go(k)}>
                <span className="block h-1 w-8 overflow-hidden rounded-full bg-white/30 group-hover:bg-white/50">
                  {k === i ? (
                    <span
                      key={i}
                      className="hs-fill"
                      data-run={auto ? "" : undefined}
                      style={auto ? { animationDuration: `${seconds}s`, animationPlayState: paused ? "paused" : "running" } : undefined}
                      onAnimationEnd={() => go(i + 1)}
                    />
                  ) : null}
                </span>
              </button>
            ))}
        </div>
      )}
      {auto && (
        <button type="button" className={`${btn} absolute bottom-0 right-3 z-30 md:right-6`} aria-pressed={userPaused} aria-label={userPaused ? "Play slideshow" : "Pause slideshow"} onClick={() => setUserPaused((v) => !v)}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden>{userPaused ? <path d="M7 4.5v15l13-7.5z" /> : <path d="M6 4h4v16H6zM14 4h4v16h-4z" />}</svg>
        </button>
      )}
    </section>
  );
}
