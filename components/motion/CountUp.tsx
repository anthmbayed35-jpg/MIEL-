"use client";

import { useEffect, useRef } from "react";
import { liveMotion } from "@/lib/motion-level";

/**
 * A real, confirmed number that counts up once when it comes into view (12 sachets, 150 mg...). The server renders the final value, so it is
 * there without JavaScript; anything that is not a whole number above zero (text, "0") is shown as it is. The width is held while counting.
 */
export function CountUp({ value }: { value: string }) {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = ref.current;
    const m = /^(~?)([1-9]\d*)$/.exec(value);
    if (!el || !m || liveMotion() !== "full" || !("IntersectionObserver" in window)) return;
    if (el.getBoundingClientRect().top < window.innerHeight) return; // already on screen: never make a visible number jump back
    const [, prefix, digits] = m;
    const to = Number(digits);
    let raf = 0;
    const done = () => {
      el.textContent = value;
      el.style.width = "";
    };
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      el.style.width = `${el.offsetWidth}px`;
      const start = performance.now();
      const step = (now: number) => {
        const t = Math.min(1, (now - start) / 900);
        el.textContent = `${prefix}${Math.max(1, Math.round(to * (1 - Math.pow(1 - t, 3))))}`;
        if (t < 1) raf = requestAnimationFrame(step);
        else done();
      };
      raf = requestAnimationFrame(step);
    });
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
      done();
    };
  }, [value]);

  return (
    <span ref={ref} className="count-up" data-count={value}>
      {value}
    </span>
  );
}
