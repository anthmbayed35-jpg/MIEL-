"use client";

import { useEffect, useRef } from "react";
import { liveMotion } from "@/lib/motion-level";

/**
 * Fade and rise on scroll, once. Plain IntersectionObserver, no library. The content is VISIBLE by default (server HTML, no JavaScript, reduced
 * motion, animations off): only an element that is still below the screen when the page has hydrated is hidden ("armed") and then revealed.
 * `delay` staggers siblings. The motion itself is CSS ([data-rv] in app/globals.css).
 */
export function Reveal({
  children,
  className = "",
  delay = 0,
  as: Tag = "div",
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
  as?: "div" | "li" | "section";
}) {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || liveMotion() === "off" || !("IntersectionObserver" in window)) return;
    if (el.getBoundingClientRect().top < window.innerHeight * 0.92) return;
    el.setAttribute("data-rv", "armed");
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          el.setAttribute("data-rv", "in");
          io.disconnect();
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.05 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      el.removeAttribute("data-rv");
    };
  }, []);

  const T = Tag as React.ElementType;
  return (
    <T ref={ref} className={`reveal ${className}`} style={delay ? ({ "--rv-delay": `${delay}ms` } as React.CSSProperties) : undefined}>
      {children}
    </T>
  );
}
