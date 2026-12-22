"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { trackEvent } from "@/lib/track-client";
import { liveMotion } from "@/lib/motion-level";

export type CartProduct = { id: string; name: string; price: number; slug: string; flavor?: string; soldOut?: boolean; /** small carton picture (480 px WebP) and its alt text and panel colour */ thumb?: string | null; thumbAlt?: string; glow?: string };

type Lines = Record<string, number>; // productId -> qty

type CartCtx = {
  products: CartProduct[];
  /** The one flat delivery fee (USD). Display only: the server prices every order. */
  deliveryFee: number;
  /** Where "SHOP THE LINEUP" and "Keep shopping" go: the primary collection. */
  lineupHref: string;
  lines: Lines;
  /** false until the saved cart has been read from the browser (so a page never flashes "empty cart") */
  ready: boolean;
  count: number;
  total: number;
  open: boolean;
  /** An admin previewing the hidden storefront (SITE_MODE=maintenance). */
  preview: boolean;
  setOpen: (v: boolean) => void;
  /** `from` = the button that was pressed: the carton flies from it to the header cart, then the drawer opens. */
  add: (id: string, qty?: number, from?: HTMLElement) => void;
  setQty: (id: string, qty: number) => void;
  clear: () => void;
};

const Ctx = createContext<CartCtx | null>(null);
const FLY_MS = 600;

/** The small carton picture flying from the pressed button to the cart icon. False when there is nothing to fly or motion is not full. */
function fly(src: string | null | undefined, from: HTMLElement | undefined): boolean {
  if (!src || !from || liveMotion() !== "full") return false;
  const target = document.querySelector<HTMLElement>("[data-cart-button]");
  if (!target || !("animate" in target)) return false;
  const a = from.getBoundingClientRect();
  const b = target.getBoundingClientRect();
  const img = document.createElement("img");
  img.src = src;
  img.alt = "";
  img.className = "fly-thumb";
  img.setAttribute("data-fly", "");
  document.body.appendChild(img);
  const x0 = a.left + a.width / 2 - 28;
  const y0 = a.top + a.height / 2 - 35;
  const x1 = b.left + b.width / 2 - 28;
  const y1 = b.top + b.height / 2 - 35;
  const move = img.animate(
    [
      { transform: `translate(${x0}px, ${y0}px) scale(1)`, opacity: 0.2 },
      { transform: `translate(${(x0 + x1) / 2}px, ${Math.min(y0, y1 + 160) - 60}px) scale(1.1)`, opacity: 1, offset: 0.4 },
      { transform: `translate(${x1}px, ${y1}px) scale(0.3)`, opacity: 0.4 },
    ],
    { duration: FLY_MS, easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "forwards" },
  );
  const gone = () => img.remove();
  move.onfinish = gone;
  move.oncancel = gone;
  window.setTimeout(gone, FLY_MS + 400);
  return true;
}
const KEY = "miel_cart_v1";

export function CartProvider({ products, deliveryFee = 5, lineupHref = "/collections/the-lineup", preview = false, children }: { products: CartProduct[]; deliveryFee?: number; lineupHref?: string; preview?: boolean; children: React.ReactNode }) {
  const [lines, setLines] = useState<Lines>({});
  const [open, setOpenState] = useState(false);
  const [ready, setReady] = useState(false);
  const opening = useRef<number | undefined>(undefined);
  const setOpen = useCallback((v: boolean) => {
    window.clearTimeout(opening.current);
    setOpenState(v);
  }, []);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) setLines(JSON.parse(raw));
    } catch {}
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(KEY, JSON.stringify(lines));
    } catch {}
  }, [lines, ready]);

  const add = useCallback(
    (id: string, qty = 1, from?: HTMLElement) => {
      // the cart is updated at once; only the drawer waits for the carton to land
      setLines((l) => ({ ...l, [id]: Math.min((l[id] ?? 0) + qty, 99) }));
      window.clearTimeout(opening.current);
      if (fly(products.find((p) => p.id === id)?.thumb, from)) opening.current = window.setTimeout(() => setOpenState(true), FLY_MS);
      else setOpenState(true);
      trackEvent("add_to_cart");
    },
    [products],
  );

  const setQty = useCallback((id: string, qty: number) => {
    setLines((l) => {
      const next = { ...l };
      if (qty <= 0) delete next[id];
      else next[id] = Math.min(qty, 99);
      return next;
    });
  }, []);

  const clear = useCallback(() => setLines({}), []);

  const value = useMemo<CartCtx>(() => {
    const valid = Object.entries(lines).filter(([id]) => products.some((p) => p.id === id));
    const count = valid.reduce((n, [, q]) => n + q, 0);
    const total = valid.reduce((n, [id, q]) => n + q * (products.find((p) => p.id === id)?.price ?? 0), 0);
    return { products, deliveryFee, lineupHref, lines, ready, count, total, open, preview, setOpen, add, setQty, clear };
  }, [products, deliveryFee, lineupHref, lines, ready, open, preview, setOpen, add, setQty, clear]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useCart() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useCart must be used inside CartProvider");
  return c;
}
