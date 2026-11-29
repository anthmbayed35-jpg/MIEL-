"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useCart } from "./CartProvider";

type Nav = { shop: string; moments: string; faq: string; menu: string; close: string; panelTitle: string; panelAll: string };

/**
 * The floating pill header: a rounded, translucent, blurred bar 12px from the screen edges with the menu button on the left, the logo in
 * the middle and the cart (with its count) on the right. The menu opens a panel under the pill: SHOP, MOMENTS, FAQ and the "Shop by moment"
 * cards (server-rendered, passed in as `panel`). Escape and a click outside close it. The pill stays in view while scrolling.
 */
export function HeaderBar({ panel, nav }: { panel: React.ReactNode; nav: Nav }) {
  const { count, setOpen } = useCart();
  const [menu, setMenu] = useState(false);
  const [solid, setSolid] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const menuBtn = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => setSolid(window.scrollY > 8));
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(raf);
    };
  }, []);

  useEffect(() => {
    if (!menu) return;
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setMenu(false);
      menuBtn.current?.focus({ preventScroll: true }); // keyboard users keep their place, and the page never scrolls to it
    };
    const click = (e: MouseEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setMenu(false);
    };
    document.addEventListener("keydown", key);
    document.addEventListener("mousedown", click);
    return () => {
      document.removeEventListener("keydown", key);
      document.removeEventListener("mousedown", click);
    };
  }, [menu]);

  const close = () => setMenu(false);
  const item = "display flex min-h-14 items-center border-b border-white/10 text-[22px] hover:text-acid";

  return (
    <div ref={root} className="site-header sticky z-40">
      <header className={`relative h-14 rounded-full border border-white/15 backdrop-blur-md transition-colors ${solid || menu ? "bg-bg/85" : "bg-bg/45"}`}>
        <div className="grid h-full grid-cols-[48px_1fr_48px] items-center gap-2 px-1.5">
          <button ref={menuBtn} type="button" aria-expanded={menu} aria-controls="site-menu" aria-label={menu ? nav.close : nav.menu} className="icon-btn" onClick={() => setMenu((v) => !v)}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
              {menu ? <path d="m6 6 12 12M18 6 6 18" /> : <path d="M4 8h16M4 16h16" />}
            </svg>
          </button>
          {/* logo 32px tall + 12px above and below = half its height of clear space on each side, in 56px */}
          <Link href="/" aria-label="MIEL+ home" className="mx-auto block py-3" onClick={close}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/miel-m-plus.png" alt="MIEL+" width={358} height={228} className="h-8 w-auto" />
          </Link>
          <button type="button" onClick={() => { setOpen(true); close(); }} className="icon-btn" aria-label={`Open cart, ${count} items`}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
              <path d="M5 8h14l-1 12H6L5 8Z" strokeLinejoin="round" />
              <path d="M9 8V6a3 3 0 0 1 6 0v2" strokeLinecap="round" />
            </svg>
            {count > 0 && <span className="badge">{count}</span>}
          </button>
        </div>

        {menu && (
          <div id="site-menu" className="absolute inset-x-0 top-[calc(100%+8px)] max-h-[calc(100svh-120px)] overflow-y-auto rounded-3xl border border-white/15 bg-bg/95 p-5 backdrop-blur-md md:p-7">
            <div className="mx-auto max-w-[1100px]">
              <nav aria-label="Primary">
                <ul className="md:grid md:grid-cols-3 md:gap-x-8">
                  <li><Link href="/#shop" className={item} onClick={close}>{nav.shop}</Link></li>
                  <li><Link href="/#moments" className={item} onClick={close}>{nav.moments}</Link></li>
                  <li><Link href="/#faq" className={item} onClick={close}>{nav.faq}</Link></li>
                </ul>
              </nav>
              <p className="eyebrow mb-3 mt-6">{nav.panelTitle}</p>
              {panel}
              <p className="mt-3">
                <Link href="/products" className="link inline-flex min-h-12 items-center text-[15px]" onClick={close}>{nav.panelAll}</Link>
              </p>
            </div>
          </div>
        )}
      </header>
    </div>
  );
}
