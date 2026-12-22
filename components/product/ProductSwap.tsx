"use client";

import { createContext, startTransition, useCallback, useContext, useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { liveMotion } from "@/lib/motion-level";

type Swap = { go: (href: string, label: string) => void };
const SwapContext = createContext<Swap | null>(null);
export const useProductSwap = () => useContext(SwapContext);

/** Elements of the product page that animate when the flavour changes carry data-pswap="gallery|title|price|buy" (the CSS is in app/globals.css). */
const SAFETY_MS = 1500;

type ViewTransition = { finished: Promise<unknown> };
type DocWithVT = Document & { startViewTransition?: (cb: () => Promise<void>) => ViewTransition };

/**
 * Switching flavour on a product page is ONE smooth page, not a reload: the link click is handled here, the URL and history are updated by the router
 * (back and forward work, the page title follows), the other two products are prefetched by the switcher so the swap is instant, and the change is animated:
 *  - View Transitions API where it exists: the old content fades out (150 ms), the new one slides up and fades in (about 420 ms, 24 px, staggered title, price,
 *    buy box) and the gallery crossfades with a small scale from 0.98 to 1; the colours (glow, selected flavour) crossfade with them.
 *  - Elsewhere the same animation with plain CSS classes on <html> (data-pswap = out, then in).
 *  - prefers-reduced-motion: the swap is immediate with a simple fade (data-pswap = fade).
 * Afterwards the page is at the top of the product, focus is back on the selected flavour, and a polite live region announces the change.
 */
export function ProductSwapProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const arrived = useRef<null | (() => void)>(null);
  const expect = useRef<string | null>(null);

  // the new product is in the DOM: back to the top of the product, then let the animation continue
  useEffect(() => {
    if (expect.current && expect.current === pathname) {
      expect.current = null;
      window.scrollTo(0, 0);
      const done = arrived.current;
      arrived.current = null;
      done?.();
    }
  }, [pathname]);

  const go = useCallback(
    (href: string, label: string) => {
      const target = new URL(href, window.location.href).pathname;
      if (target === pathname) return;
      const html = document.documentElement;
      const slug = target.split("/").pop() ?? "";
      const finish = () =>
        requestAnimationFrame(() => {
          (document.querySelector(`nav[aria-label='Choose flavour'] a[data-flavour='${slug}']`) as HTMLElement | null)?.focus({ preventScroll: true });
          const live = document.getElementById("pswap-live");
          if (live) live.textContent = `${label} selected. The page has been updated.`;
        });
      const navigate = () => startTransition(() => router.push(href, { scroll: false }));
      expect.current = target;

      if (liveMotion() === "off") {
        arrived.current = () => {
          html.setAttribute("data-pswap", "fade");
          window.setTimeout(() => html.removeAttribute("data-pswap"), 300);
          finish();
        };
        navigate();
        return;
      }

      const vt = (document as DocWithVT).startViewTransition;
      if (typeof vt === "function") {
        html.setAttribute("data-pswap-vt", "");
        const t = vt.call(document, () =>
          new Promise<void>((resolve) => {
            let settled = false;
            const ok = () => {
              if (!settled) {
                settled = true;
                resolve();
              }
            };
            arrived.current = ok;
            window.setTimeout(ok, SAFETY_MS); // a slow network never freezes the page: the product simply appears when it is ready
            navigate();
          }),
        );
        const end = () => {
          html.removeAttribute("data-pswap-vt");
          finish();
        };
        t.finished.then(end, end);
        return;
      }

      // no View Transitions API: the same motion with CSS classes
      html.setAttribute("data-pswap", "out");
      const started = performance.now();
      const reveal = () => {
        html.setAttribute("data-pswap", "in");
        window.setTimeout(() => html.removeAttribute("data-pswap"), 800);
        finish();
      };
      arrived.current = () => window.setTimeout(reveal, Math.max(0, 160 - (performance.now() - started)));
      window.setTimeout(() => {
        if (html.getAttribute("data-pswap") === "out") reveal(); // safety: never leave the content hidden
      }, 4000);
      navigate();
    },
    [pathname, router],
  );

  return <SwapContext.Provider value={{ go }}>{children}</SwapContext.Provider>;
}
