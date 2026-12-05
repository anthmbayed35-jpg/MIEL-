import Link from "next/link";
import { packshot, type Product } from "@/config/products";
import { copy } from "@/config/copy";
import { money, perSachet } from "@/lib/format";
import { Photo } from "../Photo";
import { AddToCart } from "./AddToCart";

/** "rgba(r, g, b, a)" as an opaque colour. */
const solid = (rgba: string) => rgba.replace(/rgba\(([^)]+),\s*[\d.]+\)/, "rgb($1)");

/**
 * One product on a collection page: the carton packshot of the product record (its carton photo, else its first gallery image) on a panel in the
 * flavour colour (object-fit contain with padding: never cropped, a fixed aspect ratio so nothing shifts), the name, the three-word descriptor, the spec
 * line, "12 SACHETS", the price per box with the price per sachet under it, ADD TO CART (a SOLD OUT state with a WhatsApp question instead when
 * there is nothing to sell) and a link to the product page. No urgency wording anywhere.
 */
export function ProductTile({ p, priority, whatsapp }: { p: Product; priority: boolean; whatsapp: string }) {
  const c = copy();
  const photo = packshot(p);
  const href = `/products/${p.slug}`;
  const wa = `https://wa.me/${whatsapp}?text=${encodeURIComponent(c.collection.notifyText.replace("{name}", p.name))}`;
  return (
    <article className="flex h-full w-full flex-col overflow-hidden rounded-[28px] border border-white/15 bg-[#2a2622] shadow-[0_16px_50px_rgba(0,0,0,0.4)]" data-product={p.slug}>
      <Link href={href} aria-label={`${p.name} product page`} className="relative block aspect-square overflow-hidden md:aspect-[4/5]" style={{ background: solid(p.glow) }}>
        <span aria-hidden className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-black/25 to-transparent" />
        {photo ? (
          <span className="packshot absolute inset-[6%] block"><Photo src={photo.src} alt={photo.alt} name={p.name} sizes="(min-width: 1024px) 320px, (min-width: 768px) 38vw, 68vw" priority={priority} fit="contain" className="h-full w-full" /></span>
        ) : (
          <span role="img" aria-label={`${p.name} (image placeholder)`} className="absolute inset-0 flex items-center justify-center">
            <span className="mono !text-body opacity-70">{p.name}</span>
          </span>
        )}
      </Link>
      <div className="flex flex-1 flex-col p-5 md:p-6">
        <h2 className="display h-product">
          <Link href={href} className="link">{p.name}</Link>
        </h2>
        <p className="display mt-1 text-[17px] leading-tight text-fg">{p.pageCopy?.descriptor3 ?? p.descriptor}</p>
        <p className="mono mt-3">{p.spec}</p>
        <p className="mono mt-0.5 !text-body">{c.lineup.twelve}</p>
        <div className="mt-3 border-t border-white/10 pt-3">
          <p className="flex items-baseline gap-2">
            <span className="display text-[30px] leading-none">{money(p.price)}</span>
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
