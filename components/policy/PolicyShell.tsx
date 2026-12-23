import Link from "next/link";
import { getCatalog } from "@/lib/catalog";
import { Blobs } from "@/components/Blobs";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Sections";

/** The frame of every policy page: the header, a calm background, a readable column and the footer. */
export async function PolicyShell({ children, back = { href: "/policies", label: "← POLICIES" } }: { children: React.ReactNode; back?: { href: string; label: string } | null }) {
  const cat = await getCatalog();
  return (
    <>
      <Header products={cat.products} links={cat.navLinks} lineupHref={cat.lineupHref} />
      <main className="relative isolate overflow-x-clip">
        <Blobs spots={[{ x: "-10%", y: "0%" }, { x: "65%", y: "30%", delay: -9 }]} />
        <div className="mx-auto max-w-3xl px-5 phone:px-4 pb-24 phone:pb-12 pt-[130px] md:px-8 md:pt-[150px]">
          {back && (
            <Link href={back.href} className="mono inline-flex min-h-12 min-w-12 items-center !text-body">
              {back.label}
            </Link>
          )}
          {children}
        </div>
      </main>
      <Footer store={cat.store} navLinks={cat.navLinks} lineupHref={cat.lineupHref} products={cat.products} />
    </>
  );
}
