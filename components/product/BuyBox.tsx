"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Product } from "@/config/products";
import { money } from "@/lib/format";
import { useCart } from "../CartProvider";

/** Quantity selector + ADD TO CART, plus the mobile sticky bar (shown after the main button scrolls away). */
export function BuyBox({ product }: { product: Product }) {
  const { add, open } = useCart();
  const [qty, setQty] = useState(1);
  const [stuck, setStuck] = useState(false);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const btn = useRef<HTMLButtonElement>(null);
  const total = qty * product.price;

  // Show the bar once the main button has scrolled out of view above the viewport.
  // (A scroll check, not IntersectionObserver: the button can start below the fold and be scrolled straight past,
  // which never triggers an intersection change.)
  useEffect(() => {
    let raf = 0;
    const check = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const el = btn.current;
        if (el) setStuck(el.getBoundingClientRect().bottom < 0);
      });
    };
    check();
    window.addEventListener("scroll", check, { passive: true });
    window.addEventListener("resize", check);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", check);
      window.removeEventListener("resize", check);
    };
  }, []);

  const addToCart = () => add(product.id, qty);

  if (product.soldOut)
    return (
      <div role="status" className="glass p-5">
        <p className="display text-[22px]">SOLD OUT</p>
        <p className="mt-1 text-[16px]">This one is out of stock right now. Message us on WhatsApp and we&apos;ll tell you when it&apos;s back.</p>
        <button disabled className="btn btn-block mt-4 !w-full opacity-50" aria-disabled="true">SOLD OUT</button>
      </div>
    );

  return (
    <>
      <div className="flex items-center gap-3">
        <div className="glass-flat flex items-center" role="group" aria-label="Quantity">
          <button
            className="flex h-14 w-14 items-center justify-center text-[28px] text-fg disabled:opacity-40"
            onClick={() => setQty((q) => Math.max(1, q - 1))}
            disabled={qty <= 1}
            aria-label="Decrease quantity"
          >
            −
          </button>
          <span className="display w-12 text-center text-[22px]" aria-live="polite">
            {qty}
          </span>
          <button
            className="flex h-14 w-14 items-center justify-center text-[28px] text-fg disabled:opacity-40"
            onClick={() => setQty((q) => Math.min(99, q + 1))}
            aria-label="Increase quantity"
          >
            +
          </button>
        </div>
        <p className="text-[16px] font-medium text-body">{qty === 1 ? "1 box" : `${qty} boxes`}</p>
      </div>

      <button ref={btn} onClick={addToCart} className="btn btn-block mt-4 !w-full">
        ADD TO CART · {money(total)}
      </button>

      {/* Mobile sticky bar. Hidden while the cart drawer is open. Portalled to <body> so no section's stacking context can paint over it. */}
      {mounted &&
        createPortal(
        <div
          aria-hidden={!stuck || open}
          inert={!stuck || open}
          className={`glass-strong !bg-[rgba(35,32,28,0.9)] fixed inset-x-3 bottom-3 z-30 flex items-center gap-3 rounded-2xl p-3 pb-[max(12px,env(safe-area-inset-bottom))] transition-[transform,opacity] duration-300 motion-reduce:transition-none md:hidden ${
            stuck && !open ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-[130%] opacity-0"
          }`}
        >
          <div className="min-w-0 flex-1">
            <p className="display truncate text-[16px]">{product.name}</p>
            <p className="mono !text-body">
              {qty} × · <span className="accent">{money(total)}</span>
            </p>
          </div>
          <button onClick={addToCart} className="btn btn-sm !min-h-12 shrink-0">
            ADD TO CART
          </button>
        </div>,
          document.body,
        )}
    </>
  );
}

/** Yellow CTA used in the final section. Adds one box. */
export function AddOneButton({ product }: { product: Product }) {
  const { add } = useCart();
  if (product.soldOut) return <button disabled className="btn opacity-50" aria-disabled="true">{product.name} IS SOLD OUT</button>;
  return (
    <button onClick={() => add(product.id)} className="btn">
      ADD {product.name} TO CART
    </button>
  );
}
