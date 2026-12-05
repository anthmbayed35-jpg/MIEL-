import Link from "next/link";
import type { Product } from "@/config/products";
import { findPhoto } from "@/config/products";
import { defaultNavLinks, menuLinks, type NavLink } from "@/config/nav-links";
import { LINEUP_PATH } from "@/config/collections";
import { copy } from "@/config/copy";
import { money } from "@/lib/format";
import { HeaderBar } from "./HeaderBar";
import { photoSet } from "./Photo";

/** The menu thumbnail of a product photo: one small WebP (480 px wide) so the browser has one URL to preload and to show. */
function thumb(src: string): string | null {
  const s = photoSet(src);
  if (s) return s.src.replace(/-\d+\.webp$/, "-480.webp");
  return /^(https:\/\/|\/media\/)/.test(src) ? src : null;
}

/** The product image the product page shows first: the pouch packshot of its own gallery (database or config), else its first gallery image. */
function packshot(p: Product) {
  return findPhoto(p, "pouch-hero") ?? p.images[0] ?? null;
}

/**
 * The product cards of the menu (server-rendered, so no photo data reaches the client bundle). Each: the pouch packshot of the product record on a panel
 * tinted with the flavour colour (object-fit contain with padding, fixed 4:5 box so nothing shifts, a dark gradient while it loads), the name, the
 * three-word descriptor and the price. The images are lazy but inside the open menu (so they load at once when it opens); HeaderBar fetches the same URLs when the page is idle, so they are usually cached. Not eager: React would turn eager images into preload hints that compete with the hero.
 */
function MenuProducts({ products }: { products: Product[] }) {
  return (
    <ul className="grid grid-cols-1 gap-3 md:grid-cols-3 md:gap-4">
      {products.map((p) => {
        const photo = packshot(p);
        const src = photo ? thumb(photo.src) : null;
        return (
          <li key={p.id}>
            <Link
              href={`/products/${p.slug}`}
              className="group flex min-h-[132px] items-center gap-4 rounded-2xl border border-white/15 bg-white/5 p-3 transition-colors hover:border-acid focus-visible:border-acid md:min-h-0 md:flex-col md:items-stretch md:p-4"
            >
              <span
                className="relative block aspect-[4/5] w-24 shrink-0 overflow-hidden rounded-xl md:w-full"
                style={{ background: `radial-gradient(90% 75% at 50% 35%, ${p.glow}, #1c1a17 92%)` }}
              >
                {src && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={src} alt={`${p.name} honey pouch`} width={480} height={600} loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-contain p-2" />
                )}
              </span>
              <span className="min-w-0">
                <span className="display block text-[22px] leading-none">{p.name}</span>
                <span className="mono mt-2 block !text-[13px]">{p.pageCopy?.descriptor3 ?? p.descriptor}</span>
                <span className="mt-2 block text-[17px] text-fg">{money(p.price)}</span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * JOB: the way around the site. The floating pill with a menu button, the logo and the cart. The menu holds the links of config/nav-links.ts
 * (SHOP, FAQ, BECOME AN AMBASSADOR; editable in the admin) and the product cards (RED BURN, GOLD, CREATINE in the lineup order).
 */
export function Header({ products, links, lineupHref }: { products: Product[]; links?: NavLink[] | null; lineupHref?: string }) {
  const n = copy().nav;
  const shown = products.filter((p) => p.kind !== "bundle").slice(0, 3);
  const preload = shown.map((p) => {
    const photo = packshot(p);
    return photo ? thumb(photo.src) : null;
  }).filter((u): u is string => !!u);
  const items = menuLinks(links ?? defaultNavLinks(n, lineupHref)).map((l) => ({ id: l.id, label: l.label, href: l.href }));
  return <HeaderBar panel={<MenuProducts products={shown} />} nav={n} links={items} preload={preload} allHref={lineupHref ?? LINEUP_PATH} />;
}
