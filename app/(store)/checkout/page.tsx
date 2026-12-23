import { getCatalog } from "@/lib/catalog";
import { policyLinks } from "@/lib/policies";
import { checkoutTree, searchIndexVersion } from "@/lib/locations";
import { activePaymentMethods } from "@/lib/payments";
import { Blobs } from "@/components/Blobs";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Sections";
import { CheckoutForm } from "@/components/checkout/CheckoutForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Checkout", robots: { index: false, follow: false } };

export default async function CheckoutPage() {
  const cat = await getCatalog();
  const methods = activePaymentMethods(cat.store.cod_enabled).map((m) => ({ id: m.id, label: m.label, description: m.description }));
  return (
    <>
      <Header products={cat.products} links={cat.navLinks} lineupHref={cat.lineupHref} />
      <main className="relative isolate overflow-x-clip">
        <Blobs spots={[{ x: "-10%", y: "0%" }, { x: "65%", y: "35%", delay: -9 }]} />
        <div className="mx-auto max-w-6xl px-5 phone:px-4 pb-24 phone:pb-12 pt-[calc(var(--header-h,72px)+32px)] phone:pt-[calc(var(--header-h,52px)+24px)] md:px-8 md:pt-[calc(var(--header-h,88px)+40px)]">
          <p className="mono mb-3">CHECKOUT</p>
          <h1 className="display h-section mb-8 phone:mb-6">
            Almost there<span className="accent">.</span>
          </h1>
          <CheckoutForm methods={methods} whatsapp={cat.store.whatsapp} tree={checkoutTree()} indexVersion={searchIndexVersion()} mapsKey={process.env.GOOGLE_MAPS_API_KEY ?? ""} legal={["terms", "shipping", "returns"].map((s) => policyLinks().find((p) => p.slug === s)).filter((p): p is NonNullable<typeof p> => !!p)} />
        </div>
      </main>
      <Footer store={cat.store} navLinks={cat.navLinks} lineupHref={cat.lineupHref} policies={cat.policies} />
    </>
  );
}
