import { Header } from "@/components/Header";
import { Footer } from "@/components/Sections";
import { ProductSwapProvider } from "@/components/product/ProductSwap";
import { getCatalog } from "@/lib/catalog";

// Rendered per request like the pages below it.
export const dynamic = "force-dynamic";

/**
 * The frame of every product page. It sits ABOVE the [slug] segment, so when the visitor switches flavour (RED BURN / GOLD / CREATINE) the header, the
 * footer and the polite live region stay mounted and only the product changes (see components/product/ProductSwap.tsx). The announcement strip, the cart
 * and the tracker are mounted by app/(store)/layout.tsx and never remount either.
 */
export default async function ProductsLayout({ children }: { children: React.ReactNode }) {
  const cat = await getCatalog();
  return (
    <ProductSwapProvider>
      <Header products={cat.products} links={cat.navLinks} lineupHref={cat.lineupHref} />
      {children}
      <Footer store={cat.store} navLinks={cat.navLinks} lineupHref={cat.lineupHref} policies={cat.policies} products={cat.products} />
      <div id="pswap-live" role="status" aria-live="polite" className="sr-only" />
    </ProductSwapProvider>
  );
}
