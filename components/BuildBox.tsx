"use client";

import { useState } from "react";
import type { Product } from "@/config/products";
import { copy } from "@/config/copy";
import { money } from "@/lib/format";
import { useCart } from "./CartProvider";

/**
 * BUILD YOUR BOX: pick how many boxes of each flavour and see the live total. Shown only when the store has a bundle/variety product.
 * The total is the plain sum of the box prices: no discount. It adds the chosen boxes of each flavour to the cart.
 */
export function BuildBox({ products }: { products: Product[] }) {
  const { add } = useCart();
  const b = copy().lineup.box;
  const list = products.filter((p) => !p.soldOut);
  const [qty, setQty] = useState<Record<string, number>>({});
  const total = list.reduce((sum, p) => sum + (qty[p.id] ?? 0) * p.price, 0);
  const count = list.reduce((n, p) => n + (qty[p.id] ?? 0), 0);
  if (!list.length) return null;
  const set = (id: string, v: number) => setQty((q) => ({ ...q, [id]: Math.max(0, Math.min(20, v)) }));
  return (
    <div className="glass mt-10 phone:mt-6 p-5 phone:p-4 md:p-8" id="build-box">
      <h3 className="display text-[24px]">{b.title}</h3>
      <p className="body-lg mt-1">{b.line}</p>
      <ul className="mt-5 divide-y divide-white/10">
        {list.map((p) => (
          <li key={p.id} className="flex min-h-16 items-center justify-between gap-3 py-2">
            <span>
              <span className="display block text-[18px]">{p.name}</span>
              <span className="mono !text-[13px] !text-body">{money(p.price)}</span>
            </span>
            <span className="glass-flat flex items-center gap-2 pr-2" role="group" aria-label={`${p.name} ${b.pouches}`}>
              <button type="button" className="h-12 w-12 text-[24px] text-fg disabled:opacity-40" onClick={() => set(p.id, (qty[p.id] ?? 0) - 1)} disabled={(qty[p.id] ?? 0) <= 0} aria-label={`Fewer ${p.name}`}>−</button>
              <span className="display w-9 text-center text-[18px]" aria-live="polite">{qty[p.id] ?? 0}</span>
              <button type="button" className="h-12 w-12 text-[24px] text-fg" onClick={() => set(p.id, (qty[p.id] ?? 0) + 1)} aria-label={`More ${p.name}`}>+</button>
            </span>
          </li>
        ))}
      </ul>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-5">
        <p className="flex items-baseline gap-3">
          <span className="mono !text-body">{b.total}</span>
          <span className="display price text-[32px] leading-none" data-testid="box-total">{money(total)}</span>
          <span className="mono !text-[13px] !text-body">{count} {b.pouches}</span>
        </p>
        <button type="button" className="btn" disabled={count === 0} onClick={() => { for (const p of list) if ((qty[p.id] ?? 0) > 0) add(p.id, qty[p.id]); setQty({}); }}>
          {b.add}
        </button>
      </div>
    </div>
  );
}
