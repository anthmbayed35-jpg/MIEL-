"use client";

import { useCallback, useEffect, useRef } from "react";
import { confettiBurst, type ConfettiRun } from "@/lib/confetti";

/**
 * The JavaScript half of the order-placed celebration (the rest is CSS keyframes, so nothing waits for hydration and nothing blocks the LCP).
 * A tiny inline script in the page decides BEFORE the first paint whether this is the first view of this order (a flag in localStorage keyed by the order
 * reference) and sets data-cele on <html>: "play" (full sequence), "fade" (prefers-reduced-motion: a simple fade, no confetti) or nothing (the final
 * state at once: a refresh or a later visit). This component then adds what CSS cannot: a short haptic tap, the confetti burst from the check mark, and the
 * order number typed out. Timers, the canvas and the typing are cleaned up when the sequence ends and when the visitor leaves the page.
 * With canReplay (an admin previewing the hidden storefront) a small button plays it again.
 */
export function OrderCelebration({ canReplay, replayLabel }: { canReplay: boolean; replayLabel: string }) {
  const timers = useRef<number[]>([]);
  const run = useRef<ConfettiRun | null>(null);

  const clear = useCallback(() => {
    for (const t of timers.current) window.clearTimeout(t);
    timers.current = [];
    run.current?.stop();
    run.current = null;
    const el = document.getElementById("cele-ref");
    if (el?.dataset.final) el.textContent = el.dataset.final; // never leave the number half typed
  }, []);

  const start = useCallback(() => {
    const html = document.documentElement;
    if (html.getAttribute("data-cele") !== "play") return;
    const at = (ms: number, fn: () => void) => timers.current.push(window.setTimeout(fn, ms));
    // a short tap where the device supports it (no sound)
    at(120, () => {
      try {
        navigator.vibrate?.(20);
      } catch {
        /* not allowed before a tap: ignore */
      }
    });
    // the burst leaves the check mark as it pops
    at(480, () => {
      const disc = document.querySelector(".cele-disc-wrap");
      if (!disc) return;
      const r = disc.getBoundingClientRect();
      run.current = confettiBurst({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
      html.setAttribute("data-cele-confetti", String(Number(html.getAttribute("data-cele-confetti") ?? 0) + 1));
    });
    // the order number types itself out
    const ref = document.getElementById("cele-ref");
    if (ref?.dataset.final) {
      const final = ref.dataset.final;
      ref.textContent = "";
      for (let i = 1; i <= final.length; i++) at(1250 + i * 70, () => (ref.textContent = final.slice(0, i)));
    }
    at(3300, clear);
  }, [clear]);

  useEffect(() => {
    start();
    return () => {
      clear();
      document.documentElement.removeAttribute("data-cele");
      document.documentElement.removeAttribute("data-cele-confetti");
    };
  }, [start, clear]);

  const replay = () => {
    const html = document.documentElement;
    clear();
    html.removeAttribute("data-cele");
    void html.offsetWidth; // restart the CSS animations
    html.setAttribute("data-cele", "play");
    start();
  };

  if (!canReplay) return null;
  return (
    <button type="button" onClick={replay} className="pill-btn pill-glass mt-4" data-testid="cele-replay">
      {replayLabel}
    </button>
  );
}
