"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { liveMotion, type MotionLevel } from "@/lib/motion-level";

type DocWithVT = Document & { startViewTransition?: (cb: () => Promise<void>) => { finished: Promise<unknown> } };

/**
 * The site-wide parts of the motion layer (the rest is CSS in app/globals.css):
 *  - keeps <html data-anim> in step with the saved level (an inline script in the store layout sets it before the first paint);
 *  - the slim acid scroll progress bar, on long pages only;
 *  - a soft fade between pages with the View Transitions API. Where it does not exist, links behave as always (instant).
 */
export function MotionRoot({ anim }: { anim: MotionLevel }) {
  const router = useRouter();
  const pathname = usePathname();
  const bar = useRef<HTMLSpanElement>(null);
  const arrived = useRef<null | (() => void)>(null);

  useEffect(() => {
    document.documentElement.setAttribute("data-anim", anim);
  }, [anim]);

  // the new page is in the DOM: let the transition show it
  useEffect(() => {
    const done = arrived.current;
    arrived.current = null;
    done?.();
  }, [pathname]);

  useEffect(() => {
    let raf = 0;
    const paint = () => {
      raf = 0;
      const el = bar.current;
      if (!el) return;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const long = max > window.innerHeight * 1.5;
      el.style.opacity = long && window.scrollY > 4 ? "1" : "0";
      el.style.transform = `scaleX(${long ? Math.min(1, window.scrollY / max).toFixed(4) : 0})`;
    };
    const queue = () => {
      if (!raf) raf = requestAnimationFrame(paint);
    };
    queue();
    window.addEventListener("scroll", queue, { passive: true });
    window.addEventListener("resize", queue);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", queue);
      window.removeEventListener("resize", queue);
    };
  }, [pathname]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const doc = document as DocWithVT;
      if (!doc.startViewTransition || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      if (liveMotion() === "off") return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      // flavour links have their own transition (components/product/ProductSwap.tsx)
      if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download") || a.hasAttribute("data-flavour")) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin || url.pathname === window.location.pathname) return;
      // only storefront pages: other areas and files are left to the browser
      if (!/^\/($|products|collections|checkout|policies|contact|credits|ambassadors|track|shop)/.test(url.pathname) || /\.[a-z0-9]+$/i.test(url.pathname)) return;
      e.preventDefault(); // next/link sees this and leaves the navigation to us
      doc.startViewTransition(
        () =>
          new Promise<void>((resolve) => {
            arrived.current = resolve;
            window.setTimeout(resolve, 900); // a slow network never freezes the page
            router.push(url.pathname + url.search + url.hash);
          }),
      );
    };
    window.addEventListener("click", onClick, true);
    return () => window.removeEventListener("click", onClick, true);
  }, [router]);

  return <span ref={bar} aria-hidden className="scroll-progress" data-scroll-progress />;
}
