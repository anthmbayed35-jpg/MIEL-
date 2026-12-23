import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { getCatalog } from "@/lib/catalog";
import { ipFromHeaders } from "@/lib/client-ip";
import { money } from "@/lib/format";
import { orderRef } from "@/lib/order-ref";
import { orderByToken } from "@/lib/order-view";
import { paymentMethod } from "@/lib/payments";
import { rateCount, rateHit } from "@/lib/rate-limit";
import { waLink } from "@/lib/phone";
import { previewAdmin } from "@/lib/preview";
import { copy } from "@/config/copy";
import { OrderCelebration } from "@/components/order/OrderCelebration";
import { TrackActions } from "@/components/order/TrackActions";
import { trackingUrl } from "@/lib/order-link";
import { STATUS_LABEL, type OrderStatus } from "@/lib/status";
import { Blobs } from "@/components/Blobs";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Sections";
import { CartThumb } from "@/components/CartThumb";
import { packshot } from "@/config/products";
import { thumbUrl } from "@/lib/thumb";

export const dynamic = "force-dynamic";
export const metadata = { title: "Your order", robots: { index: false, follow: false, nocache: true } };

/** The customer's confirmation page. Found only by an unguessable token; shows that one order and nothing else. */
export default async function OrderPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const ip = ipFromHeaders(await headers());
  if (rateCount(`order-view:miss:${ip}`) >= 30) notFound(); // guessing is locked out
  const o = orderByToken(token);
  if (!o) {
    rateHit(`order-view:miss:${ip}`, 60_000);
    notFound();
  }
  const cat = await getCatalog();
  const ref = orderRef(o.number);
  const cod = paymentMethod(o.paymentMethod)?.collectOnDelivery ?? o.paymentMethod === "cod";
  const first = o.name.split(" ")[0] || "a customer";
  const t = copy().order;
  const canReplay = !!(await previewAdmin());
  // runs before the first paint: the first view of this order plays the sequence, a refresh shows the final state
  const flagScript = `(function(){try{var d=document.documentElement,k="miel-cele:"+${JSON.stringify(ref)},r=matchMedia("(prefers-reduced-motion: reduce)").matches;if(d.getAttribute("data-anim")==="off"||localStorage.getItem(k))return;localStorage.setItem(k,"1");d.setAttribute("data-cele",r?"fade":"play")}catch(e){}})()`;
  const track = copy().order.page.track;
  const trackLink = trackingUrl(o.trackingToken);
  const shareHref = `https://wa.me/?text=${encodeURIComponent(track.shareText(ref, trackLink))}`;
  const wa = waLink(cat.store.whatsapp, `Hi MIEL+, this is ${first}. About my order ${ref}.`);
  return (
    <>
      <Header products={cat.products} links={cat.navLinks} lineupHref={cat.lineupHref} />
      <main className="relative isolate overflow-x-clip">
        <Blobs spots={[{ x: "-10%", y: "0%" }, { x: "62%", y: "35%", delay: -9 }]} />
        <div className="mx-auto max-w-3xl px-5 phone:px-4 pb-24 phone:pb-12 pt-[calc(var(--header-h,72px)+32px)] phone:pt-[calc(var(--header-h,52px)+24px)] md:px-8 md:pt-[calc(var(--header-h,88px)+40px)]">
          <script dangerouslySetInnerHTML={{ __html: flagScript }} />
          <div className="cele-disc-wrap mx-auto mb-5 h-24 w-24" aria-hidden="true">
            <span className="cele-ring" />
            <svg viewBox="0 0 96 96" className="cele-disc" width="96" height="96">
              <circle cx="48" cy="48" r="44" fill="#DAFC69" />
              <path className="cele-check" d="M28 50 L42 63 L69 34" fill="none" stroke="#14120F" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" pathLength="1" />
            </svg>
          </div>
          <h1 className="display h-section cele-head text-center">
            {t.headline}
            <span className="accent">.</span>
          </h1>
          <p className="body-lg cele-line mt-4 text-center !text-fg">{t.line}</p>
          <p className="mono cele-ref mt-4 text-center">
            {o.isTest ? "TEST ORDER " : t.refLabel + " "}
            <span id="cele-ref" data-final={ref}>
              {ref}
            </span>
          </p>
          <p className="body-lg cele-line mt-4 text-center">
            {o.isTest
              ? "This was a TEST order. It is marked TEST in the admin and is not counted in sales."
              : `Thank you, ${first}. ${t.next}`}
          </p>

          {cod && !o.isTest && (
            <div className="glass mt-6 p-5 phone:p-4">
              <p className="mono">PAYMENT</p>
              <p className="display mt-1 text-[22px]">Pay cash on delivery</p>
              <p className="mt-1 text-[17px]">Please have {money(o.total)} ready when your order arrives.</p>
            </div>
          )}

          <section className="glass cele-card mt-8 phone:mt-6 p-5 phone:p-4 md:p-8" aria-label="Your order" style={{ ["--i" as string]: 0 }}>
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="display text-[22px]">Your order</h2>
              <span className="mono">{STATUS_LABEL[o.status as OrderStatus] ?? o.status}</span>
            </div>
            <ul className="mt-4 divide-y divide-white/10">
              {o.items.map((i) => (
                <li key={i.name} className="flex items-center justify-between gap-3 py-3">
                  {(() => {
                    const prod = cat.products.find((p) => p.name === i.name);
                    const shot = prod && packshot(prod);
                    return shot ? <CartThumb src={thumbUrl(shot.src)} alt={shot.alt} name={prod.name} glow={prod.glow} width={48} /> : null;
                  })()}
                  <span className="min-w-0 flex-1 text-[18px] text-fg">
                    {i.qty} × {i.name}
                  </span>
                  <span className="text-[18px]">{money(i.unitPrice * i.qty)}</span>
                </li>
              ))}
            </ul>
            <dl className="mt-3 space-y-2 border-t border-white/10 pt-4 text-[17px]">
              <div className="flex justify-between">
                <dt>Subtotal</dt>
                <dd>{money(o.subtotal)}</dd>
              </div>
              {o.discount > 0 && (
                <div className="flex justify-between text-acid">
                  <dt>Discount</dt>
                  <dd>−{money(o.discount)}</dd>
                </div>
              )}
              <div className="flex justify-between">
                <dt>Delivery</dt>
                <dd>{o.shipping ? money(o.shipping) : "Free"}</dd>
              </div>
              <div className="flex items-baseline justify-between pt-1">
                <dt className="mono">TOTAL</dt>
                <dd className="display accent price text-[30px]">{money(o.total)}</dd>
              </div>
            </dl>
          </section>

          <section className="glass cele-card mt-6 p-5 phone:p-4 md:p-8" aria-label="Delivery address" style={{ ["--i" as string]: 1 }}>
            <h2 className="display text-[22px]">Delivery address</h2>
            <p className="body-lg mt-3 !text-fg">{o.name}</p>
            <p className="body-lg">{o.address}</p>
            {o.notes && <p className="body-lg mt-2">Notes: {o.notes}</p>}
          </section>

          <div className="cele-actions mt-8 phone:mt-6 space-y-3">
            <Link href={`/t/${o.trackingToken}`} className="btn btn-block" data-testid="track-order">
              {track.confirmBtn}
            </Link>
            <TrackActions link={trackLink} shareHref={shareHref} labels={{ copy: track.copy, copied: track.copied, share: track.share }} />
          </div>
          <div className="cele-actions mt-3 flex flex-col gap-3 md:flex-row md:justify-center">
            {!o.isTest && (
              <a href={wa} target="_blank" rel="noopener noreferrer" className="btn btn-dark">
                {t.whatsapp}
              </a>
            )}
            <a href={cat.lineupHref} className="btn">
              {t.continue}
            </a>
          </div>
          <div className="text-center">
            <OrderCelebration canReplay={canReplay} replayLabel={t.replay} />
          </div>
        </div>
      </main>
      <Footer store={cat.store} navLinks={cat.navLinks} lineupHref={cat.lineupHref} policies={cat.policies} />
    </>
  );
}
