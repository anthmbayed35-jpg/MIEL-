"use client";

import { useEffect, useRef, useState } from "react";
import { copy } from "@/config/copy";
import { useCart } from "../CartProvider";

/**
 * Every ADD TO CART button. The box goes into the cart at once; the button then shows a check and ADDED for 1.2 s (laid over the label, so the
 * button keeps its size and its accessible name) and the carton flies to the cart (components/CartProvider.tsx).
 */
export function AddButton({ id, qty = 1, className, label, children }: { id: string; qty?: number; className: string; label?: string; children: React.ReactNode }) {
  const { add } = useCart();
  const [added, setAdded] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return (
    <button
      type="button"
      className={`add-btn ${className}`}
      aria-label={label}
      data-added={added ? "" : undefined}
      onClick={(e) => {
        add(id, qty, e.currentTarget);
        setAdded(true);
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => setAdded(false), 1200);
      }}
    >
      <span aria-hidden className="add-shine" />
      <span className="add-label">{children}</span>
      {added && (
        <span aria-hidden className="add-done">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
            <path d="m4.5 12.5 5 5 10-11" />
          </svg>
          {copy().lineup.added}
        </span>
      )}
    </button>
  );
}
