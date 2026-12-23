import Link from "next/link";
import type { Product } from "@/config/products";
import { copy } from "@/config/copy";
import { money, perSachet } from "@/lib/format";
import { CardMedia } from "../CardMedia";
import { AddToCart } from "./AddToCart";

/**
 * One product on a collection page: the card image of the product record (straight and full-bleed, components/CardMedia.tsx, a fixed 4:5
 * ratio so nothing shifts), the name, the three-word descriptor, the spec
 * line, "12 SACHETS", the price per box with the price per sachet under it, ADD TO CART (a SOLD OUT state with a WhatsApp question instead when
 * there is nothing to sell) and a link to the product page. No urgency wording anywhere.
 */
export function ProductTile({ p, priority, whatsapp }: { p: Product; priority: boolean; whatsapp: string }) {
  const c = copy();
  const href = `/products/${p.slug}`;
  const wa = `https://wa.me/${whatsapp}?text=${encodeURIComponent(c.collection.notifyText.replace("{name}", p.name))}`;
  return (
    <article className="product-card flex h-full w-full flex-col overflow-hidden rounded-[28px] border border-white/15 bg-[#2a2622] shadow-[0_16px_50px_rgba(0,0,0,0.4)]" data-product={p.slug}>
      <Link href={href} aria-label={`${p.name} product page`} className="block">
        <CardMedia p={p} sizes="(min-width: 1024px) 400px, (min-width: 768px) 46vw, 92vw" priority={priority} />
      </Link>
      <div className="flex flex-1 flex-col p-5 phone:p-4 md:p-6">
        <h2 className="display h-product">
          <Link href={href} className="link">{p.name}</Link>
        </h2>
        <p className="display mt-1 text-[17px] leading-tight text-fg">{p.pageCopy?.descriptor3 ?? p.descriptor}</p>
        <p className="mono mt-3">{p.spec}</p>
        <p className="mono mt-0.5 !text-body">{c.lineup.twelve}</p>
        <div className="mt-3 border-t border-white/10 pt-3">
          <p className="flex items-baseline gap-2">
            <span className="display price text-[30px] leading-none">{money(p.price)}</span>
            <span className="mono !text-body !text-[13px]">{c.lineup.perPouch}</span>
          </p>
          <p className="mono mt-1 !text-[13px]">
            {money(perSachet(p.price), 2)} {c.lineup.perSachet}
          </p>
        </div>
        <div className="mt-auto grid gap-2 pt-4">
          {p.soldOut ? (
            <>
              <button type="button" className="btn btn-block opacity-50" disabled aria-disabled="true" aria-label={`${p.name} is sold out`}>SOLD OUT</button>
              <a href={wa} target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-block">{c.collection.notify}</a>
            </>
          ) : (
            <AddToCart id={p.id} name={p.name} label={c.lineup.add} />
          )}
          <Link href={href} className="link justify-center">VIEW {p.name}</Link>
        </div>
      </div>
    </article>
  );
}
