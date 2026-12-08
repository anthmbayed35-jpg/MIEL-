"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useProductSwap } from "./ProductSwap";

export type FlavorItem = { id: string; slug: string; name: string; bg: string; ink: string; on: boolean };

/** The three flavour buttons. A plain click switches client-side (ProductSwap); a modified click or a middle click still opens the page normally. The other products are prefetched. */
export function FlavorLinks({ items }: { items: FlavorItem[] }) {
  const router = useRouter();
  const swap = useProductSwap();
  useEffect(() => {
    for (const i of items) if (!i.on) router.prefetch(`/products/${i.slug}`);
  }, [items, router]);
  return (
    <ul className="grid grid-cols-3 gap-2">
      {items.map((p) => {
        const href = `/products/${p.slug}`;
        return (
          <li key={p.id}>
            <Link
              href={href}
              prefetch
              scroll={false}
              aria-current={p.on ? "page" : undefined}
              data-flavour={p.slug}
              data-selected={p.on ? "true" : "false"}
              onClick={(e) => {
                if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                e.preventDefault();
                if (!p.on && swap) swap.go(href, p.name);
                else if (!p.on) router.push(href);
              }}
              className={`flav-btn flex min-h-14 items-center justify-center gap-1 px-1 py-2 text-center ${p.on ? "flav-on" : "glass-flat"}`}
              style={{ ["--flav" as string]: p.bg, ...(p.on ? { background: p.bg, color: p.ink } : {}) }}
            >
              {p.on && (
                <svg aria-hidden width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" className="shrink-0">
                  <path d="m4 12.5 5 5L20 6.5" />
                </svg>
              )}
              <span className="display text-[13px] sm:text-[15px]" style={p.on ? { color: p.ink } : undefined}>{p.name}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
