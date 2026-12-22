"use client";

import { AddButton } from "../motion/AddButton";

/** ADD TO CART on a collection tile: puts one box in the cart and opens the cart drawer, without leaving the page. */
export function AddToCart({ id, name, label }: { id: string; name: string; label: string }) {
  return (
    <AddButton id={id} className="btn btn-dark btn-block" label={`${label}, ${name}`}>
      {label}
    </AddButton>
  );
}
