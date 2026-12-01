import { requirePerm } from "@/lib/auth";
import { getCatalog } from "@/lib/catalog";
import { currentVersion } from "@/lib/versioned";
import { editorRecord } from "@/lib/hero-slides";
import { HeroSlidesEditor } from "@/components/admin/HeroSlidesEditor";
import { PageHeader } from "@/components/admin/ui";
import { saveHeroSlides } from "./actions";

export const metadata = { title: "Hero slideshow" };

export default async function HeroSlidesPage() {
  await requirePerm("content.manage");
  const cat = await getCatalog();
  const rec = editorRecord(cat.heroSlides, cat.products);
  const links = [
    { label: "Shop the lineup (home page)", href: "/#shop" },
    { label: "All products", href: "/products" },
    ...cat.products.map((p) => ({ label: `Product: ${p.name}`, href: `/products/${p.slug}` })),
    { label: "FAQ (home page)", href: "/#faq" },
  ];
  return (
    <>
      <PageHeader eyebrow="Storefront" title="Hero slideshow" />
      <p className="mb-5 max-w-2xl text-[15px] text-body">The first thing on the home page. Up to six slides: a giant headline behind a tilted pouch, a short line and one button. Only enabled slides show. One slide means no arrows and no autoplay.</p>
      <HeroSlidesEditor action={saveHeroSlides} initial={rec} version={currentVersion("pages_content", "hero_slides")} links={links} usingDefaults={!cat.heroSlides} />
    </>
  );
}
