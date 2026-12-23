import { Blobs } from "@/components/Blobs";
import { TrackLookupForm } from "@/components/order/TrackLookupForm";
import { copy } from "@/config/copy";

export const dynamic = "force-dynamic";
export const metadata = { title: "Track your order", robots: { index: false, follow: false, nocache: true } };

/** Order number + phone number -> the tracking page. See app/actions/track.ts (generic answer, rate limit, lockout). Open in maintenance mode. */
export default function TrackPage() {
  const t = copy().order.page.track;
  return (
    <main className="relative isolate min-h-screen overflow-x-clip">
      <Blobs spots={[{ x: "-10%", y: "0%" }, { x: "62%", y: "35%", delay: -9 }]} />
      <div className="mx-auto max-w-xl px-5 phone:px-4 pb-24 phone:pb-12 pt-10 md:px-8 md:pt-14">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/miel-full.png" alt="MIEL+" width={1051} height={228} className="mb-8 phone:mb-6 h-10 w-auto" />
        <h1 className="display h-section">
          {t.lookupTitle}
          <span className="accent">.</span>
        </h1>
        <p className="body-lg mt-4">{t.lookupSub}</p>
        <TrackLookupForm labels={{ orderNumber: t.orderNumber, phone: t.phone, button: t.button }} />
      </div>
    </main>
  );
}
