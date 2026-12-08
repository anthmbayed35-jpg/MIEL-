"use client";

import Link from "next/link";
import { useState } from "react";
import { reorderFromQr } from "@/app/actions/reorder";
import { useCart } from "@/components/CartProvider";

/**
 * ORDER AGAIN: one tap adds the same products and quantities to the cart (today's prices, nothing carried over) and opens the cart drawer. A product that
 * is sold out or no longer sold is left out and named in a clear message; the rest is still added. The tap is counted on the order (a number only).
 */
export function ReorderButtons({ token, labels }: { token: string; labels: { again: string; different: string; added: string; none: string; missing: string } }) {
  const cart = useCart();
  const [msg, setMsg] = useState<string>("");
  const [busy, setBusy] = useState(false);

  async function again() {
    setBusy(true);
    setMsg("");
    try {
      const r = await reorderFromQr(token);
      if (!r.ok) {
        setMsg(labels.none);
        return;
      }
      const missing: string[] = [];
      let added = 0;
      for (const i of r.items) {
        const p = cart.products.find((x) => x.id === i.productId);
        if (!p || p.soldOut) missing.push(i.name);
        else {
          cart.add(p.id, i.qty);
          added++;
        }
      }
      if (!added) setMsg(labels.none);
      else if (missing.length) setMsg(labels.missing.replace("{names}", missing.join(", ")));
      else setMsg(labels.added);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <button type="button" onClick={again} disabled={busy} className="btn btn-block" data-testid="reorder">
        {labels.again}
      </button>
      <p role="status" aria-live="polite" className="mt-3 min-h-[1.5em] text-center text-[16px] text-fg" data-testid="reorder-msg">
        {msg}
      </p>
      <p className="mt-1 text-center">
        <Link href={cart.lineupHref} className="link inline-flex min-h-12 items-center text-[17px]" data-testid="choose-different">
          {labels.different}
        </Link>
      </p>
    </div>
  );
}
