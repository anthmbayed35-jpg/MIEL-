"use client";

import { useCart } from "../CartProvider";

/** ADD TO CART on a collection tile: puts one pouch in the cart and opens the cart drawer, without leaving the page. */
export function AddToCart({ id, name, label }: { id: string; name: string; label: string }) {
  const { add } = useCart();
  return (
    <button type="button" className="btn btn-dark btn-block" onClick={() => add(id)} aria-label={`${label}, ${name}`}>
      {label}
    </button>
  );
}
