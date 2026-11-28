"use client";

import Link from "next/link";
import { useRef } from "react";
import { findPhoto, type Product } from "@/config/products";
import { copy } from "@/config/copy";
import { money, perSachet } from "@/lib/format";
import { Blobs } from "./Blobs";
import { BuildBox } from "./BuildBox";
import { useCart } from "./CartProvider";
import { ProductImage } from "./ProductImage";
import { Reveal } from "./Reveal";

/** "rgba(r, g, b, a)" as an opaque colour. */
const solid = (rgba: string) => rgba.replace(/rgba\(([^)]+),\s*[\d.]+\)/, "rgb($1)");

/** One product card: the pouch tilted on a panel in the flavour colour, then the name, descriptor, spec, price and a black ADD TO CART pill. */
function Card({ p }: { p: Product }) {
  const { add } = useCart();
  const c = copy().lineup;
  return (
    <div className="flex h-full flex-col overflow-hidden rounded-[28px] border border-white/15 bg-[#2a2622] shadow-[0_16px_50px_rgba(0,0,0,0.4)]">
      <Link href={`/products/${p.slug}`} aria-label={`${p.name} product page`} className="relative block overflow-hidden px-6 pb-5 pt-6 md:px-8 md:pb-6 md:pt-8" style={{ background: solid(p.glow) }}>
        <span aria-hidden className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-black/25 to-transparent" />
        <div className="tilt tilt-live relative mx-auto aspect-[4/5] w-[68%] md:w-[78%]" style={{ ["--tilt" as string]: "-8deg" }}>
          <ProductImage photo={findPhoto(p, "pouch-hero")} alt={p.imageAlt} label={`${p.name} IMAGE`} sizes="(min-width: 1024px) 300px, 70vw" className="h-full w-full" />
        </div>
      </Link>
      <div className="flex flex-1 flex-col p-4 md:p-6">
        <h3 className="display h-product">
          <Link href={`/products/${p.slug}`} className="link !py-0">{p.name}</Link>
        </h3>
        <p className="display mt-1 text-[17px] leading-tight text-fg">{p.pageCopy?.descriptor3 ?? p.descriptor}</p>
        <p className="mono mt-3">{p.spec}</p>
        <p className="mono mt-0.5 !text-body">{c.twelve}</p>
        <div className="mt-3 border-t border-white/10 pt-3">
          <p className="flex items-baseline gap-2">
            <span className="display text-[30px] leading-none">{money(p.price)}</span>
            <span className="mono !text-body !text-[13px]">{c.perPouch}</span>
          </p>
          <p className="mono mt-1 !text-[13px]">
            {money(perSachet(p.price), 2)} {c.perSachet}
          </p>
        </div>
        <div className="mt-auto pt-4">
          {p.soldOut ? (
            <button className="btn btn-block opacity-50" disabled aria-disabled="true" aria-label={`${p.name} is sold out`}>SOLD OUT</button>
          ) : (
            <button className="btn btn-dark btn-block" onClick={() => add(p.id)} aria-label={`Add ${p.name} to cart`}>
              {c.add}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/** The confirmed "what's in it" and "how do I use it" answers. Anything that is TBC is not here. */
function Accordions({ products }: { products: Product[] }) {
  const c = copy().lineup;
  const steps = copy().howTo.steps;
  const inside = c.inside.items.filter((i) => products.some((p) => p.name === i.name));
  return (
    <div className="mt-8 grid gap-2 md:mt-10 md:gap-3 lg:grid-cols-2">
      {inside.length > 0 && (
        <details className="glass group px-5">
          <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-3 [&::-webkit-details-marker]:hidden">
            <span className="display text-[18px]">{c.inside.title}</span>
            <span aria-hidden className="display accent text-[32px] leading-none transition-transform group-open:rotate-45 motion-reduce:transition-none">+</span>
          </summary>
          <ul className="space-y-2 pb-5">
            {inside.map((i) => (
              <li key={i.name} className="text-[17px] leading-snug text-body"><strong className="font-semibold text-fg">{i.name}.</strong> {i.line}</li>
            ))}
          </ul>
        </details>
      )}
      <details className="glass group px-5">
        <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-3 [&::-webkit-details-marker]:hidden">
          <span className="display text-[18px]">{c.use.title}</span>
          <span aria-hidden className="display accent text-[32px] leading-none transition-transform group-open:rotate-45 motion-reduce:transition-none">+</span>
        </summary>
        <ol className="space-y-2 pb-5">
          {steps.map((s, i) => (
            <li key={s.title} className="text-[17px] leading-snug text-body"><span className="accent mono mr-2">{String(i + 1).padStart(2, "0")}</span><strong className="font-semibold text-fg">{s.title}.</strong> {s.text}</li>
          ))}
        </ol>
      </details>
    </div>
  );
}

/**
 * JOB: three ways to fuel, side by side, with the price and ADD TO CART in reach. A snap carousel on phones (the next card peeks; arrow keys
 * and two buttons move it), three columns on desktop. Under the cards: four round fact badges, the two accordions and, only if a bundle product
 * exists in the store, a BUILD YOUR BOX picker with a live total (no discount). Used on the home page (#shop) and on /products.
 */
export function Lineup({ products, total, title = true, heading, children, id = "shop", extras = true }: { products: Product[]; total?: number; title?: boolean; heading?: React.ReactNode; children?: React.ReactNode; id?: string; extras?: boolean }) {
  const c = copy().lineup;
  const track = useRef<HTMLUListElement>(null);
  const single = products.filter((p) => p.kind !== "bundle");
  const hasBundle = products.some((p) => p.kind === "bundle");
  const step = (dir: 1 | -1) => {
    const el = track.current;
    if (el) el.scrollBy({ left: dir * (el.firstElementChild as HTMLElement).offsetWidth, behavior: "smooth" });
  };
  return (
    <section id={id} className="panel panel-edge relative isolate scroll-mt-4 overflow-x-clip">
      <Blobs spots={[{ x: "70%", y: "-4%" }, { x: "-15%", y: "50%", delay: -10 }]} />
      <div className="mx-auto max-w-[1280px] px-5 py-12 md:px-8 md:py-24">
        {heading}
        {title && (
          <Reveal>
            <p className="eyebrow mb-3">{c.kicker}</p>
            <h2 className="display h-section mb-6 md:mb-12">
              {c.title1} <span className="accent">{c.title2}</span>
            </h2>
          </Reveal>
        )}
        <ul
          ref={track}
          tabIndex={0}
          role="group"
          aria-roledescription="carousel"
          aria-label={c.carousel}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight") { e.preventDefault(); step(1); }
            else if (e.key === "ArrowLeft") { e.preventDefault(); step(-1); }
          }}
          className="no-scrollbar -mx-5 flex snap-x snap-mandatory gap-4 overflow-x-auto scroll-px-5 px-5 pb-6 md:mx-0 md:grid md:grid-cols-3 md:gap-6 md:overflow-visible md:px-0 md:pb-0"
        >
          {single.map((p) => (
            <li key={p.id} className="w-[78%] shrink-0 snap-center md:w-auto">
              <Card p={p} />
            </li>
          ))}
        </ul>
        {extras && (
          <>
            <ul className="mt-8 flex flex-nowrap justify-center gap-2 md:mt-10 md:gap-4" aria-label="Facts">
              {c.badges.map((b) => (
                <li key={b} className="badge-round mono !text-[13px] !leading-tight !tracking-[0.08em] !text-fg">{b}</li>
              ))}
            </ul>
            <Accordions products={single} />
            {hasBundle && <BuildBox products={single} />}
          </>
        )}

        {total !== undefined && total > products.length && (
          <div className="mt-10 text-center">
            <Link href="/products" className="btn">SEE ALL {total} PRODUCTS</Link>
          </div>
        )}
        {children}
      </div>
    </section>
  );
}
