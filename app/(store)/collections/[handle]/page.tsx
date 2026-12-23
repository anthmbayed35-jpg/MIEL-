import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Blobs } from "@/components/Blobs";
import { Header } from "@/components/Header";
import { ProductTile } from "@/components/collection/ProductTile";
import { Footer } from "@/components/Sections";
import { copy } from "@/config/copy";
import { collectionPath } from "@/config/collections";
import { SITE } from "@/config/site";
import { groupScene } from "@/lib/media";
import { getCatalog } from "@/lib/catalog";
import { collectionByHandle } from "@/lib/collections";
import { absoluteUrl } from "@/lib/site-url";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ handle: string }> };

/** Title, description, canonical and Open Graph (the lineup group picture, 1200x630) for a collection. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { handle } = await params;
  const cat = await getCatalog();
  const col = collectionByHandle(cat, handle);
  if (!col) return {};
  const c = copy().collection;
  const title = col.seoTitle || `${col.title} | ${SITE.name}`;
  const description = col.seoDescription || c.seoDescription;
  const og = groupScene().og;
  const image = og ? absoluteUrl(og.path) : undefined;
  const url = collectionPath(col.handle);
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: url },
    openGraph: { title, description, type: "website", url, ...(image ? { images: [{ url: image, width: 1200, height: 630, alt: "The MIEL+ lineup: RED BURN, GOLD and CREATINE cartons" }] } : {}) },
    twitter: { card: "summary_large_image", title, description, ...(image ? { images: [image] } : {}) },
  };
}

/**
 * JOB: every product in one short page. Breadcrumb, H1, one line, the confirmed facts, the cards (admin order, shown ones only), the footer. The
 * collections are edited at Admin > Storefront > Collections (config/collections.ts has the defaults and the rules).
 */
export default async function CollectionPage({ params }: Props) {
  const { handle } = await params;
  const cat = await getCatalog();
  const col = collectionByHandle(cat, handle);
  if (!col) notFound();
  const c = copy().collection;
  const facts = c.facts.split(" · ");
  const group = groupScene().wide;
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: col.title,
    description: col.seoDescription || c.seoDescription,
    url: absoluteUrl(collectionPath(col.handle)),
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: col.products.length,
      itemListElement: col.products.map((p, i) => ({ "@type": "ListItem", position: i + 1, url: absoluteUrl(`/products/${p.slug}`), name: `${p.name} ${p.descriptor}` })),
    },
  };
  return (
    <>
      <Header products={cat.products} links={cat.navLinks} lineupHref={cat.lineupHref} />
      <main className="relative isolate overflow-x-clip pb-16 phone:pb-12 pt-[104px] md:pb-24 md:pt-[120px]">
        <Blobs spots={[{ x: "-10%", y: "0%" }, { x: "65%", y: "30%" }]} />
        <div className="mx-auto max-w-[1280px] px-5 phone:px-4 md:px-8">
          <nav aria-label="Breadcrumb" className="mono !text-body mb-3 flex flex-wrap items-center gap-x-2">
            <Link href="/" className="link !text-body">{c.home}</Link>
            <span aria-hidden>/</span>
            <span aria-current="page" className="!text-acid py-3">{col.title.toUpperCase()}</span>
          </nav>
          <h1 className="display h-section">{col.title}</h1>
          <p className="body-lg mt-3 max-w-xl">{col.line}</p>
          <ul className="mt-5 flex flex-wrap gap-2" aria-label="Facts">
            {facts.map((f) => (
              <li key={f} className="mono inline-flex min-h-10 items-center rounded-full border border-acid/60 bg-bg/40 px-4 !text-[13px]">{f}</li>
            ))}
          </ul>
          {group && (
            // the three cartons together, 16:9 in a 16:9 frame: nothing is cropped
            <div className="mt-6 overflow-hidden rounded-[28px] border border-white/15 shadow-[0_16px_50px_rgba(0,0,0,0.4)]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={group.path}
                srcSet={`${group.path.replace(".webp", "-768.webp")} 768w, ${group.path.replace(".webp", "-1280.webp")} 1280w, ${group.path} 1920w`}
                sizes="(min-width: 1280px) 1216px, calc(100vw - 40px)"
                alt="The MIEL+ lineup: RED BURN, GOLD and CREATINE cartons, side by side"
                width={1920}
                height={1080}
                decoding="async"
                className="block aspect-video w-full object-cover"
              />
            </div>
          )}
          <ul className="mt-8 phone:mt-6 grid grid-cols-1 gap-5 phone:gap-4 md:grid-cols-2 md:gap-6 lg:grid-cols-3" aria-label={col.title}>
            {col.products.map((p, i) => (
              <li key={p.id} className="flex">
                <ProductTile p={p} priority={i === 0} whatsapp={cat.store.whatsapp} />
              </li>
            ))}
          </ul>
        </div>
      </main>
      <Footer store={cat.store} navLinks={cat.navLinks} lineupHref={cat.lineupHref} policies={cat.policies} products={cat.products} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
    </>
  );
}
