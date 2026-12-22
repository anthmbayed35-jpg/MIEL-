import { Header } from "@/components/Header";
import { Hero } from "@/components/Hero";
import { Ticker } from "@/components/Ticker";
import { HoneyLine } from "@/components/motion/Decor";
import { Lineup } from "@/components/Lineup";
import { MiniCartBar } from "@/components/MiniCartBar";
import { ColourBlocks, CompareMatrix, HoneyBand } from "@/components/HomeSections";
import { AthletesSection, ExpertSection, FounderSection, GallerySection, ReviewsSection, TrustedSection } from "@/components/SocialProof";
import { HOME_LINEUP_LIMIT } from "@/lib/lineup";
import { Faq, Footer } from "@/components/Sections";
import { getCatalog } from "@/lib/catalog";
import { storefrontSlides } from "@/lib/hero-slides";
import { enabledSections, HOME_SECTIONS } from "@/config/homepage";
import { approvedProof } from "@/config/social-proof";
import { SITE, CURRENCY } from "@/config/site";

export default async function Home() {
  const cat = await getCatalog();
  const { products } = cat;
  const faqs = cat.faq.filter((f) => !/\bTBC\b/.test(f.a)).slice(0, 6);
  const shown = products.slice(0, HOME_LINEUP_LIMIT);
  const proof = approvedProof();
  const slideshow = storefrontSlides(cat.heroSlides, products);

  /**
   * Each section by id (config/homepage.ts decides the order and the enabled flags). A section with nothing real to show is null here,
   * whatever its flag says: no approved reviews, photos, quote, athlete videos, "trusted by" entries or founder -> not on the page at all.
   * Never add fake ratings, sales counts, press logos, testimonials, athlete names or customer photos.
   */
  const sections: Record<string, React.ReactNode> = {
    // 2. Hero slideshow (admin: Storefront > Hero slideshow): giant headline behind a tilted carton, pill button, arrows
    hero: <Hero slides={slideshow.slides} settings={slideshow.settings} />,
    // 3. Ticker: confirmed facts, always moving
    ticker: <Ticker descriptors={shown.map((p) => p.pageCopy?.tagline).filter((t): t is string => !!t)} />,
    // 4. The lineup (#shop): three ways to fuel, badges, accordions (and BUILD YOUR BOX only if a bundle exists)
    lineup: <Lineup products={shown} allHref={cat.lineupHref} />,
    // 5. Colour blocks: one per product, in the lineup order
    blocks: <ColourBlocks products={shown} />,
    // 8. Honey statement band (approved copy only)
    honey: (
      <>
        <HoneyBand />
        <HoneyLine />
      </>
    ),
    // 9. Comparison (every row needs owner approval: docs/COPY.md)
    compare: (
      <>
        <CompareMatrix />
        <HoneyLine />
      </>
    ),
    // 10. Social proof: disabled by default AND hidden until real approved entries exist
    expert: <ExpertSection expert={proof.expert} />,
    reviews: <ReviewsSection reviews={cat.testimonials} />,
    athletes: <AthletesSection athletes={proof.athletes} />,
    gallery: <GallerySection gallery={cat.gallery} />,
    trusted: <TrustedSection items={proof.trustedBy} />,
    founder: <FounderSection founder={proof.founder} />,
    // FAQ (#faq): unconfirmed answers hidden, WhatsApp ASK US. The page ends here, then the footer. (The ingredients grid, the when-to-use section
    // and the closing band are switched off in config/homepage.ts; their components stay in components/HomeSections.tsx.)
    faq: faqs.length ? <Faq items={faqs} whatsapp={cat.store.whatsapp} /> : null,
  };

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "Organization", name: SITE.name, url: SITE.url, areaServed: "LB" },
      ...products.map((p) => ({
        "@type": "Product",
        name: `${p.name} ${p.descriptor}`,
        description: p.flavor,
        brand: { "@type": "Brand", name: SITE.name },
        offers: { "@type": "Offer", price: p.price, priceCurrency: CURRENCY, availability: p.soldOut ? "https://schema.org/OutOfStock" : "https://schema.org/InStock" },
      })),
    ],
  };
  return (
    <>
      <Header products={cat.products} links={cat.navLinks} lineupHref={cat.lineupHref} />
      <main>
        {enabledSections(HOME_SECTIONS).map((id) => {
          const node = sections[id];
          // a hidden section leaves nothing behind, not even an empty wrapper
          return node ? (
            <div key={id} data-section={id} className="contents">
              {node}
            </div>
          ) : null;
        })}
      </main>
      <MiniCartBar />
      <Footer store={cat.store} navLinks={cat.navLinks} lineupHref={cat.lineupHref} policies={cat.policies} products={products} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
    </>
  );
}
