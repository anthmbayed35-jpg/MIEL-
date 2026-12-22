import { requirePerm } from "@/lib/auth";
import { MEDIA } from "@/config/media";
import { getCatalog } from "@/lib/catalog";
import { currentVersion } from "@/lib/versioned";
import { editorRecord } from "@/lib/hero-slides";
import { listLibrary } from "@/lib/media-library";
import { HeroSlidesEditor } from "@/components/admin/HeroSlidesEditor";
import { PageHeader } from "@/components/admin/ui";
import { STOREFRONT_TABS, SubNav } from "@/components/admin/SubNav";
import { saveHeroSlides } from "./actions";

export const metadata = { title: "Hero slideshow" };

export default async function HeroSlidesPage() {
  const admin = await requirePerm("content.manage");
  const cat = await getCatalog();
  const rec = editorRecord(cat.heroSlides, cat.products);
  const library = [
    { src: MEDIA.heroMain.wide.path, label: "Home hero picture, desktop" },
    { src: MEDIA.heroMain.tall.path, label: "Home hero picture, phones" },
    ...(await listLibrary()).filter((i) => !i.broken).map((i) => ({ src: i.src, label: i.title })),
  ];
  const links = [
    { label: "THE LINEUP (collection page)", href: cat.lineupHref },
    { label: "Lineup section of the home page", href: "/#shop" },
    ...cat.products.map((p) => ({ label: `Product: ${p.name}`, href: `/products/${p.slug}` })),
    { label: "FAQ (home page)", href: "/#faq" },
  ];
  return (
    <>
      <PageHeader eyebrow="Storefront" title="Hero slideshow" />
      <SubNav items={STOREFRONT_TABS} role={admin.role} />
      <p className="mb-5 max-w-2xl text-[15px] text-body">The first thing on the home page. Up to eight slides: a finished picture with one button, or a headline and carton over a background. Only enabled slides show. One slide means no arrows and no autoplay. Switch a slide on with its On box.</p>
      <HeroSlidesEditor library={library} action={saveHeroSlides} initial={rec} version={currentVersion("pages_content", "hero_slides")} links={links} usingDefaults={!cat.heroSlides} />
    </>
  );
}
