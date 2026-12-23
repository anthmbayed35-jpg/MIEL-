import { Blobs } from "@/components/Blobs";
import { copy } from "@/config/copy";

export const metadata = { title: "Order not found", robots: { index: false, follow: false, nocache: true } };

/** The ONE answer for a wrong, old or regenerated tracking link: no hint about whether an order exists. */
export default function TrackingNotFound() {
  const t = copy().order.page;
  return (
    <main className="relative isolate min-h-screen overflow-x-clip">
      <Blobs spots={[{ x: "-10%", y: "0%" }, { x: "60%", y: "40%", delay: -9 }]} />
      <div className="mx-auto max-w-xl px-5 phone:px-4 pb-24 phone:pb-12 pt-14 phone:pt-10 text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/miel-full.png" alt="MIEL+" width={1051} height={228} className="mx-auto mb-10 phone:mb-6 h-10 w-auto" />
        <h1 className="display h-section">{t.notFoundTitle}</h1>
        <p className="body-lg mt-4">{t.notFoundText}</p>
      </div>
    </main>
  );
}
