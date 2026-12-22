"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useCart } from "./CartProvider";

type Nav = { menu: string; close: string; panelTitle: string; panelAll: string };
type MenuLink = { id: string; label: string; href: string };

/**
 * The floating pill header: a rounded, translucent, blurred bar 12px from the screen edges with the menu button on the left, the logo in
 * the middle and the cart (with its count) on the right. The menu opens a panel under the pill: SHOP, MOMENTS, FAQ and the "Shop by moment"
 * cards (server-rendered, passed in as `panel`). Escape and a click outside close it. The pill stays in view while scrolling.
 */
export function HeaderBar({ panel, nav, links, preload = [], allHref, policies = [] }: { panel: React.ReactNode; nav: Nav; links: MenuLink[]; preload?: string[]; allHref: string; policies?: { slug: string; title: string; href: string }[] }) {
  const { count, setOpen, ready } = useCart();
  const [bump, setBump] = useState(0);
  const before = useRef<number | null>(null);
  // the cart icon bounces and the number rolls up when something is added (not when the saved cart is first read)
  useEffect(() => {
    if (!ready) return;
    if (before.current !== null && count > before.current) setBump((b) => b + 1);
    before.current = count;
  }, [count, ready]);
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

  // The menu's product pictures are fetched at the first idle moment after the page has hydrated (after the first paint), at low priority so the
  // hero image keeps the bandwidth. They are in the cache, or already on their way, when the menu opens.
  useEffect(() => {
    if (!preload.length) return;
    let cancelled = false;
    const run = () => {
      if (cancelled) return;
      for (const u of preload) {
        const img = new Image();
        img.decoding = "async";
        (img as HTMLImageElement & { fetchPriority?: string }).fetchPriority = "low";
        img.src = u;
      }
    };
    const w = window as unknown as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number; cancelIdleCallback?: (h: number) => void };
    const handle = w.requestIdleCallback ? w.requestIdleCallback(run, { timeout: 2000 }) : window.setTimeout(run, 400);
    return () => {
      cancelled = true;
      if (w.requestIdleCallback && w.cancelIdleCallback) w.cancelIdleCallback(handle);
      else window.clearTimeout(handle);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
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

  // Choosing a link closes the menu and puts focus back on the menu button without scrolling (the new page opens at its top).
  const close = () => {
    setMenu(false);
    menuBtn.current?.focus({ preventScroll: true });
  };
  const item = "display flex min-h-14 items-center border-b border-white/10 py-2 text-[22px] leading-[1.1] hover:text-acid focus-visible:text-acid";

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
          <button type="button" onClick={() => { setOpen(true); close(); }} className="icon-btn" aria-label={`Open cart, ${count} items`} data-cart-button data-cart-bump={bump ? "" : undefined}>
            <svg key={bump} width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
              <path d="M5 8h14l-1 12H6L5 8Z" strokeLinejoin="round" />
              <path d="M9 8V6a3 3 0 0 1 6 0v2" strokeLinecap="round" />
            </svg>
            {count > 0 && <span className="badge overflow-hidden"><span key={count}>{count}</span></span>}
          </button>
        </div>

        {menu && (
          <div id="site-menu" className="absolute inset-x-0 top-[calc(100%+8px)] max-h-[calc(100svh-120px)] overflow-y-auto rounded-3xl border border-white/15 bg-[#1c1a17]/[0.98] p-5 backdrop-blur-md md:p-7">
            <div className="mx-auto max-w-[1100px]">
              <nav aria-label="Primary">
                <ul className="flex flex-col gap-2 md:grid md:grid-cols-2 md:gap-x-8">
                  {links.map((l) => (
                    <li key={l.id}><Link href={l.href} className={item} onClick={close}>{l.label}</Link></li>
                  ))}
                </ul>
              </nav>
              <p className="eyebrow mb-3 mt-6">{nav.panelTitle}</p>
              <div onClick={(e) => { if ((e.target as HTMLElement).closest("a")) close(); }}>{panel}</div>
              <p className="mt-3">
                <Link href={allHref} className="link inline-flex min-h-12 items-center text-[15px]" onClick={close}>{nav.panelAll}</Link>
              </p>
              {policies.length > 0 && (
                <nav aria-label="Policies" className="mt-4 border-t border-white/10 pt-3" data-testid="menu-policies">
                  <p className="eyebrow mb-1">POLICIES</p>
                  <ul className="flex flex-col gap-2 md:grid md:grid-cols-3 md:gap-x-8">
                    {policies.map((p) => (
                      <li key={p.slug}><Link href={p.href} className={item} onClick={close}>{p.title}</Link></li>
                    ))}
                  </ul>
                </nav>
              )}
            </div>
          </div>
        )}
      </header>
    </div>
  );
}
