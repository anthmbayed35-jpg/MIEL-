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
import { findPhoto } from "@/config/products";
import { getCatalog } from "@/lib/catalog";
import { collectionByHandle } from "@/lib/collections";
import { absoluteUrl } from "@/lib/site-url";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ handle: string }> };

/** Title, description, canonical and Open Graph (the first product's picture) for a collection. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { handle } = await params;
  const cat = await getCatalog();
  const col = collectionByHandle(cat, handle);
  if (!col) return {};
  const c = copy().collection;
  const title = col.seoTitle || `${col.title} | ${SITE.name}`;
  const description = col.seoDescription || c.seoDescription;
  const first = col.products[0];
  const shot = first ? (first.ogImage ?? (findPhoto(first, "pouch-hero") ?? first.images[0])?.src) : undefined;
  const image = shot ? absoluteUrl(/\.(png|jpe?g)$/.test(shot) ? shot : `${shot}-1080.webp`) : undefined;
  const url = collectionPath(col.handle);
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: url },
    openGraph: { title, description, type: "website", url, ...(image ? { images: [{ url: image, alt: first?.name }] } : {}) },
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
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: col.title,
    description: col.seoDescription || c.seoDescription,
    url: absoluteUrl(collectionPath(col.handle)),
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: col.products.length,
      itemListElement: col.products.map((p, i) => ({ "@type": "ListItem", position: i + 1, url: absoluteUrl(`/products/${p.slug}`), name: p.name })),
    },
  };
  return (
    <>
      <Header products={cat.products} links={cat.navLinks} lineupHref={cat.lineupHref} />
      <main className="relative isolate overflow-x-clip pb-16 pt-[104px] md:pb-24 md:pt-[120px]">
        <Blobs spots={[{ x: "-10%", y: "0%" }, { x: "65%", y: "30%" }]} />
        <div className="mx-auto max-w-[1280px] px-5 md:px-8">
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
          <ul className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-2 md:gap-6 lg:grid-cols-3" aria-label={col.title}>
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
