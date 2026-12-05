import Link from "next/link";
import { copy } from "@/config/copy";
import { LINEUP_PATH } from "@/config/collections";
import { findPhoto, type Product } from "@/config/products";
import type { Pic } from "@/lib/media";
import { lifestyleFor } from "@/lib/media";
import { Blobs } from "./Blobs";
import { Fan } from "./Fan";
import { IconBefore, IconDuring, IconEveryDay, IconOnTheGo } from "./icons";
import { PicView } from "./media/PicView";
import { ProductImage } from "./ProductImage";
import { Reveal } from "./Reveal";

const wrap = "mx-auto max-w-[1280px] px-5 md:px-8";
const solid = (rgba: string) => rgba.replace(/rgba\(([^)]+),\s*[\d.]+\)/, "rgb($1)");
const INK_DARK = "#23201C";
const INK_LIGHT = "#F2EFE8";
/** Dark text on a light flavour colour (gold, blue), off-white on a dark one (crimson). */
function inkFor(rgb: string) {
  const m = rgb.match(/(\d+)\D+(\d+)\D+(\d+)/);
  if (!m) return INK_LIGHT;
  const [r, g, b] = [Number(m[1]), Number(m[2]), Number(m[3])].map((v) => {
    const x = v / 255;
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.3 ? INK_DARK : INK_LIGHT;
}

/**
 * JOB (colour blocks): one full-bleed block per product in its flavour colour, alternating with the dark sections: a huge three-word
 * headline, the pouch tilted with the open sachet leaning on it (overlapping the block edge a little on desktop), four confirmed callouts in
 * a 2x2 grid (big numerals, small mono labels) and a SHOP pill. In the order of the lineup. Nothing here is TBC.
 */
export function ColourBlocks({ products }: { products: Product[] }) {
  const t = copy().blocks;
  const list = products.filter((p) => p.kind !== "bundle" && p.pageCopy);
  if (!list.length) return null;
  return (
    <div id="blocks">
      {list.map((p, i) => {
        const c = p.pageCopy!;
        const bg = solid(p.glow);
        const ink = inkFor(bg);
        const light = ink === INK_LIGHT;
        const flip = i % 2 === 1;
        const sachet = findPhoto(p, "sachet-open") ?? findPhoto(p, "ingredients");
        return (
          <section key={p.id} id={`block-${p.slug}`} aria-label={`${p.name}: ${c.descriptor3}`} className="block relative isolate overflow-x-clip" style={{ ["--block" as string]: bg, ["--ink" as string]: ink, zIndex: 30 - i }}>
            <div className={`${wrap} grid gap-4 py-7 md:gap-8 md:py-24 lg:grid-cols-12 lg:gap-x-14 lg:gap-y-6`}>
              <Reveal className={`lg:row-start-1 lg:col-span-6 ${flip ? "lg:col-start-7" : "lg:col-start-1"}`}>
                <p className="eyebrow mb-3">{c.moment.label}</p>
                <h2 className="display text-[clamp(2.1rem,0.8rem+6.5vw,8rem)] leading-[0.95] lg:text-[clamp(3rem,4.2vw,5rem)]" style={{ color: ink }}>{c.descriptor3}</h2>
                <p className="mono mt-3 !tracking-[0.14em]">{p.name}</p>
              </Reveal>

              <Reveal delay={60} className={`lg:row-span-2 lg:row-start-1 lg:col-span-6 ${flip ? "lg:col-start-1" : "lg:col-start-7"}`}>
                <div className="relative mx-auto aspect-[1/0.62] w-full max-w-[440px] sm:aspect-[1/1] lg:max-w-[520px] lg:translate-y-12">
                  <div className="tilt absolute left-[6%] top-0 w-[50%] sm:left-[2%] sm:w-[64%]" style={{ ["--tilt" as string]: "-8deg" }}>
                    <div className="aspect-[4/5] w-full">
                      <ProductImage photo={findPhoto(p, "pouch-hero")} alt={p.imageAlt} label={p.name} sizes="(min-width: 1024px) 340px, 60vw" className="h-full w-full" />
                    </div>
                  </div>
                  {sachet && (
                    <div className="tilt absolute bottom-0 right-[6%] z-10 w-[38%] sm:right-0 sm:w-[46%]" style={{ ["--tilt" as string]: "11deg" }}>
                      <div className="aspect-[4/5] w-full">
                        <ProductImage photo={sachet} alt={sachet.alt} label={`${p.name} SACHET`} sizes="(min-width: 1024px) 240px, 42vw" className="h-full w-full" />
                      </div>
                    </div>
                  )}
                </div>
              </Reveal>

              <Reveal delay={100} className={`lg:row-start-2 lg:col-span-6 ${flip ? "lg:col-start-7" : "lg:col-start-1"}`}>
                <ul className="grid grid-cols-2 gap-x-5 gap-y-4" aria-label={t.statsLabel}>
                  {c.stats.map((s, n) => (
                    <li key={`${s.caption}-${n}`} className="border-t-2 pt-3" style={{ borderColor: ink }}>
                      <p className="display text-[clamp(1.75rem,1.2rem+4vw,4.25rem)] leading-none" style={{ color: ink }}>
                        {s.value}
                        {s.unit && <span className="ml-1 text-[0.4em]">{s.unit}</span>}
                      </p>
                      <p className="mono mt-2 !text-[13px] !leading-tight !tracking-[0.1em]">{s.caption}</p>
                    </li>
                  ))}
                </ul>
                <div className="mt-5 md:mt-8">
                  <Link href={`/products/${p.slug}`} className={light ? "btn" : "btn btn-dark"}>
                    {t.shop} {p.name}
                  </Link>
                </div>
              </Reveal>
            </div>
          </section>
        );
      })}
    </div>
  );
}

/** One ingredient photo: a supplied lifestyle image (macro shots) or the product's own photo. null = no picture, so the card is hidden. */
function ingredientPic(key: string, byslug: Record<string, Product | undefined>): React.ReactNode {
  const shot = (slug: string, n: number): Pic | null => lifestyleFor(byslug[slug] as Product)[n]?.tall ?? null;
  const alt = "";
  const sizes = "(min-width: 1024px) 380px, 46vw";
  const cls = "h-full w-full";
  const pic = (p: Pic | null) => (p ? <PicView pic={p} sizes={sizes} className={cls} /> : null);
  const photo = (slug: string, kind: "ingredients") => {
    const ph = byslug[slug] && findPhoto(byslug[slug] as Product, kind);
    return ph ? <ProductImage photo={ph} alt={alt} label={key} sizes={sizes} className={cls} /> : null;
  };
  switch (key) {
    case "honey":
      return byslug.gold ? pic(shot("gold", 1)) : byslug["red-burn"] ? pic(shot("red-burn", 1)) : null;
    case "pomegranate":
      return byslug["red-burn"] ? pic(shot("red-burn", 1)) : null;
    case "beetroot":
      return byslug["red-burn"] ? photo("red-burn", "ingredients") : null;
    case "caffeine":
      return byslug.gold ? photo("gold", "ingredients") : null;
    case "creatine":
      return byslug.creatine ? pic(shot("creatine", 1)) : null;
    default:
      return null;
  }
}

/**
 * JOB (ingredients): show what goes in, as photos. Only confirmed ingredients; a card whose copy is TBC, or whose product is not in the
 * store, is hidden (the page renders nothing when no card is left). Two columns on a phone.
 */
export function Ingredients({ products }: { products: Product[] }) {
  const t = copy().ingredients;
  const byslug: Record<string, Product | undefined> = Object.fromEntries(products.map((p) => [p.slug, p]));
  const cards = t.cards
    .filter((c) => !/\bTBC\b/.test(c.line))
    .map((c) => ({ ...c, image: ingredientPic(c.key, byslug) }))
    .filter((c) => c.image);
  if (!cards.length) return null;
  return (
    <section id="ingredients" className="relative isolate overflow-x-clip">
      <Blobs spots={[{ x: "65%", y: "-10%" }, { x: "-15%", y: "60%", delay: -11 }]} />
      <div className={`${wrap} py-10 md:py-24`}>
        <Reveal>
          <p className="eyebrow mb-3">{t.kicker}</p>
          <h2 className="display h-section mb-6 md:mb-12">
            {t.title1} <span className="accent">{t.title2}</span>
          </h2>
        </Reveal>
        <ul className="grid grid-cols-2 gap-3 md:gap-5 lg:grid-cols-5">
          {cards.map((c, i) => (
            <Reveal as="li" key={c.key} delay={i * 50} className="overflow-hidden rounded-2xl border border-white/10 bg-[#2a2622]">
              <div className="relative aspect-[3/2] w-full overflow-hidden sm:aspect-[4/5]">
                {c.image}
                {c.tag && <span className="mono absolute left-2 top-2 rounded-full bg-bg/80 px-3 py-1 !text-[13px]">{c.tag}</span>}
              </div>
              <div className="p-3 md:p-4">
                <h3 className="text-[15px] font-extrabold uppercase leading-tight tracking-wide text-fg md:text-[17px]">{c.name}</h3>
                <p className="mt-1 text-[15px] leading-snug text-body md:text-[16px]">{c.line}</p>
              </div>
            </Reveal>
          ))}
        </ul>
      </div>
    </section>
  );
}

const ICONS = [IconBefore, IconDuring, IconEveryDay, IconOnTheGo];
const MOMENT_ORDER = ["gold", "red-burn", "creatine"];

/**
 * JOB (when to use): let the visitor spot their moment and go to the right product. One full-width lifestyle photo, then four icon cards
 * (BEFORE THE WORK, THE LONG PUSH, EVERY DAY, ON THE GO), each with its one-line why-today and a link, and a SHOP THE LINEUP pill. Anchor: #moments.
 */
export function WhenToUse({ products }: { products: Product[] }) {
  const t = copy().whenToUse;
  const cards = MOMENT_ORDER.map((slug) => products.find((p) => p.slug === slug)).filter((p): p is Product => !!p && !!p.pageCopy).map((p) => ({ key: p.slug, label: p.pageCopy!.moment.label, line: p.pageCopy!.whyToday, href: `/products/${p.slug}` }));
  cards.push({ key: "on-the-go", label: t.onTheGo.label, line: t.onTheGo.line, href: LINEUP_PATH });
  const hero = products.find((p) => p.slug === "gold") ?? products[0];
  const shot = hero ? lifestyleFor(hero)[2]?.wide : null;
  return (
    <section id="moments" className="panel panel-edge relative isolate scroll-mt-4 overflow-x-clip">
      {shot && (
        <div className="relative h-[180px] w-full overflow-hidden md:h-[440px]">
          <PicView pic={shot} sizes="100vw" className="h-full w-full" position="50% 55%" />
          <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-[#1c1916] via-transparent to-transparent" />
        </div>
      )}
      <div className={`${wrap} py-10 md:py-20`}>
        <Reveal>
          <p className="eyebrow mb-3">{t.kicker}</p>
          <h2 className="display h-section mb-8 md:mb-12">
            {t.title1} <span className="accent">{t.title2}</span>
          </h2>
        </Reveal>
        <ul className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
          {cards.map((c, i) => {
            const Icon = ICONS[i];
            return (
              <Reveal as="li" key={c.key} delay={i * 60}>
                <Link href={c.href} className="glass glass-hover flex h-full min-h-[170px] flex-col p-4 md:p-6">
                  <span className="grid h-12 w-12 place-items-center rounded-full border border-acid/50 text-acid"><Icon /></span>
                  <span className="display mt-3 text-[15px] leading-tight md:text-[20px]">{c.label}</span>
                  <span className="mt-2 flex-1 text-[15px] leading-snug text-body md:text-[18px]">{c.line}</span>
                  <span aria-hidden className="mono mt-3 !text-[13px]">→</span>
                </Link>
              </Reveal>
            );
          })}
        </ul>
        <div className="mt-7 text-center md:mt-10">
          <Link href={LINEUP_PATH} className="btn">{t.cta}</Link>
        </div>
      </div>
    </section>
  );
}

/**
 * JOB (honey statement): a calm cream band that says honey is the base. Approved lines only; hidden when there are none. The headline needs
 * owner approval (docs/COPY.md).
 */
export function HoneyBand() {
  const h = copy().honey;
  const lines = h.lines.filter((l) => l.trim() && !/\bTBC\b/.test(l));
  if (!lines.length) return null;
  return (
    <section id="honey" aria-label={`${h.title1} ${h.title2}`} className="relative isolate overflow-x-clip bg-fg" style={{ color: INK_DARK }}>
      <div className={`${wrap} py-10 md:py-28`}>
        <Reveal className="mx-auto max-w-4xl text-center">
          <p className="eyebrow justify-center !text-[#23201C] before:!bg-[#23201C]">{h.kicker}</p>
          <h2 className="display mt-4 text-[clamp(3rem,1.5rem+9vw,9rem)] leading-[0.95]" style={{ color: INK_DARK }}>
            {h.title1} {h.title2}
          </h2>
          <div className="mt-6 space-y-2">
            {lines.map((l) => (
              <p key={l} className="text-[19px] font-medium leading-snug md:text-[24px]" style={{ color: INK_DARK }}>{l}</p>
            ))}
          </div>
        </Reveal>
      </div>
    </section>
  );
}

/**
 * JOB (comparison): factual, non-disparaging attributes of product TYPES (no brand names). From 640px up: a table. Below 640px: one full-width
 * card per row (the row label, the MIEL+ answer large in acid, then the four alternatives in a 2x2 grid), so nothing needs a sideways swipe.
 * All wording is in config/copy.ts and needs owner approval before launch (docs/COPY.md).
 */
export function CompareMatrix() {
  const m = copy().compare;
  return (
    <section id="compare" className="relative isolate overflow-x-clip">
      <div className={`${wrap} py-10 md:py-20`}>
        <Reveal>
          <p className="eyebrow mb-3">{m.kicker}</p>
          <h2 className="display h-section mb-6 md:mb-8">
            {m.title1} <span className="accent">{m.title2}</span>
          </h2>
        </Reveal>
        {/* phones: one card per row */}
        <ul className="space-y-2 sm:hidden" aria-label={`${m.title1} ${m.title2}`} data-compare-cards>
          {m.rows.map((r) => {
            const [big, ...rest] = r.cells[0].split(" ");
            return (
              <Reveal as="li" key={r.label} className="glass-flat px-3 py-2.5">
                <h3 className="text-[16px] font-extrabold uppercase leading-snug tracking-wide text-fg">{r.label}</h3>
                <p className="mt-0.5 flex items-baseline gap-2">
                  <span className="display accent text-[26px] leading-none">{big}</span>
                  {rest.length > 0 && <span className="mono !text-[13px] !text-acid">{rest.join(" ")}</span>}
                </p>
                <dl className="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-1">
                  {r.cells.slice(1).map((cell, i) => (
                    <div key={i}>
                      <dt className="mono !text-[13px] !leading-tight !text-body">{m.shortCols[i]}</dt>
                      <dd className="text-[15px] leading-snug text-fg">{cell}</dd>
                    </div>
                  ))}
                </dl>
              </Reveal>
            );
          })}
        </ul>
        {/* tablet and desktop: the table */}
        <Reveal className="glass hidden overflow-hidden sm:block">
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={`${m.title1} ${m.title2}`}>
            <table className="w-full border-separate border-spacing-0 text-left">
              <thead>
                <tr>
                  <th scope="col" className="sticky left-0 z-10 bg-[#2a2622] px-4 py-4"><span className="sr-only">Attribute</span></th>
                  {m.cols.map((c, i) => (
                    <th key={c} scope="col" className={`mono px-4 py-4 text-center !text-[13px] ${i === 0 ? "bg-acid/15 !text-acid" : "!text-body"}`}>{c}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {m.rows.map((r) => (
                  <tr key={r.label}>
                    <th scope="row" className="sticky left-0 z-10 border-t border-white/10 bg-[#2a2622] px-4 py-3 text-[16px] font-semibold text-fg">{r.label}</th>
                    {r.cells.map((cell, i) => (
                      <td key={i} className={`border-t border-white/10 px-4 py-3 text-center text-[16px] ${i === 0 ? "bg-acid/10 font-semibold text-fg" : "text-body"}`}>{cell}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Reveal>
        <p className="mt-4 text-[15px] text-body">{m.note}</p>
      </div>
    </section>
  );
}

/**
 * JOB (closing band): mirrors the hero: the three pouches fanned together, FUEL THE GRIND and one pill button. On product pages it keeps
 * its own line and button (`action`) and the closing image.
 */
export function ClosingCta({ media, action, home = false, products = [] }: { media: { wide: Pic; tall: Pic } | null; action?: React.ReactNode; home?: boolean; products?: Product[] }) {
  const cp = copy();
  const f = home ? cp.closing : cp.finalCta;
  return (
    <section id={home ? "closing" : undefined} className="relative isolate overflow-hidden bg-black">
      {media && !home && (
        <>
          <PicView pic={media.tall} sizes="100vw" className="absolute inset-0 -z-20 h-full w-full opacity-55 md:hidden" position="50% 50%" />
          <PicView pic={media.wide} sizes="100vw" className="absolute inset-0 -z-20 hidden h-full w-full opacity-55 md:block" position="50% 50%" />
        </>
      )}
      {home && media && <PicView pic={media.wide} sizes="100vw" className="absolute inset-0 -z-20 h-full w-full opacity-35" position="50% 50%" />}
      <span aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(to_top,#000_6%,rgba(0,0,0,0.35)_60%,rgba(0,0,0,0.6)_100%)]" />
      <Blobs spots={[{ x: "50%", y: "-30%" }, { x: "-10%", y: "30%", delay: -8 }]} />
      <div className={`${wrap} ${home ? "grid items-center gap-5 py-9 md:py-28 lg:grid-cols-12 lg:gap-12" : "py-20 md:py-36"}`}>
        <Reveal className={home ? "text-center lg:col-span-6 lg:text-left" : ""}>
          {home && <p className="mono inline-flex min-h-10 items-center rounded-full border border-acid/60 px-3 !text-[13px] !tracking-[0.03em] sm:px-4 sm:!tracking-[0.12em]">{cp.heroPill}</p>}
          <h2 className={`display leading-[1.02] ${home ? "mt-4 text-[clamp(2.25rem,1rem+6vw,6rem)]" : "text-[clamp(2.25rem,1rem+6vw,6rem)]"}`}>
            {f.title1}
            <br />
            <span className="accent">{f.title2}</span>
          </h2>
          <div className="mt-8">
            {action ?? (
              <Link href={LINEUP_PATH} className="btn">
                {f.cta}
              </Link>
            )}
          </div>
        </Reveal>
        {home && (
          <Reveal delay={80} className="mx-auto w-full max-w-[290px] md:max-w-[460px] lg:col-span-6 lg:max-w-[560px] lg:justify-self-end">
            <Fan products={products} className="lg:scale-105" />
          </Reveal>
        )}
      </div>
    </section>
  );
}
