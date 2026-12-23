import crypto from "node:crypto";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { getAdmin } from "@/lib/auth";
import { getCatalog } from "@/lib/catalog";
import { ipFromHeaders } from "@/lib/client-ip";
import { money } from "@/lib/format";
import { countQrScan } from "@/lib/order-link";
import { orderRef } from "@/lib/order-ref";
import { publicOrderByToken } from "@/lib/order-public";
import { rateCount, rateHit, rateLimit } from "@/lib/rate-limit";
import { waLink } from "@/lib/phone";
import { previewAdmin } from "@/lib/preview";
import { inMaintenance } from "@/lib/site-mode";
import { copy } from "@/config/copy";
import { SACHETS_PER_POUCH } from "@/config/site";
import { packshot } from "@/config/products";
import { thumbUrl } from "@/lib/thumb";
import { Blobs } from "@/components/Blobs";
import { CartThumb } from "@/components/CartThumb";
import { ReorderButtons } from "@/components/order/ReorderButtons";

export const dynamic = "force-dynamic";
export const metadata = { title: "Your order", robots: { index: false, follow: false, nocache: true, noarchive: true } };

const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { timeZone: "Asia/Beirut", day: "numeric", month: "long" });

/**
 * The page behind the QR code on the invoice and packing slip: ORDER AGAIN. Found ONLY by the order's QR token. No status tracker here (tracking has its
 * own page and its own token); just one small status line, the items, the total and the buttons. Shows the first name only (no phone, address or note).
 * Public and reachable in maintenance mode, never cached or indexed, rate limited per IP, one generic answer for a wrong token. Every real scan is
 * counted on the order (a number and a time, nothing about the visitor; an admin opening it, or the same device again within 10 minutes, is not counted).
 */
export default async function QrOrderPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const h = await headers();
  const ip = ipFromHeaders(h);
  if (rateCount(`o-view:miss:${ip}`) >= 30 || !rateLimit(`o-view:all:${ip}`, 120, 60_000)) notFound(); // guessing and hammering are locked out
  const o = publicOrderByToken(token);
  if (!o) {
    rateHit(`o-view:miss:${ip}`, 60_000);
    notFound();
  }
  if (!(await getAdmin())) {
    const once = crypto.createHash("sha256").update(`${ip}|${token}`).digest("hex").slice(0, 24);
    if (rateHit(`qr-scan:${once}`, 10 * 60_000) === 1) countQrScan(token);
  }
  const cat = await getCatalog();
  const t = copy().order.page;
  const ref = orderRef(o.number);
  const wa = waLink(cat.store.whatsapp, `Hi MIEL+, this is ${o.firstName || "a customer"}. About my order ${ref}.`);
  const canOrder = !inMaintenance() || !!(await previewAdmin()); // orders are closed while the storefront is hidden
  const statusLine = o.ended
    ? (t.status as Record<string, unknown>)[o.ended.status] ?? o.ended.status
    : o.status === "delivered"
      ? t.status.delivered(day(o.deliveredAt ?? o.createdAt))
      : o.status === "out_for_delivery"
        ? t.status.out_for_delivery
        : ["confirmed", "packed"].includes(o.status)
          ? t.status.confirmed
          : t.status.placed;

  return (
    <main className="relative isolate overflow-x-clip">
      <Blobs spots={[{ x: "-10%", y: "0%" }, { x: "62%", y: "35%", delay: -9 }]} />
      <div className="mx-auto max-w-2xl px-5 phone:px-4 pb-24 phone:pb-12 pt-10 md:px-8 md:pt-14">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/miel-full.png" alt="MIEL+" width={1051} height={228} className="mb-8 phone:mb-6 h-10 w-auto" />
        {o.isTest && (
          <p className="mono mb-4 inline-block rounded-full border border-[#fcd34d]/60 px-4 py-2 !text-[#fcd34d]" data-testid="test-label">
            {t.testLabel}
          </p>
        )}
        <p className="mono mb-2">{t.title}</p>
        <h1 className="display h-section">
          {ref}
          <span className="accent">.</span>
        </h1>
        <p className="mono mt-3 !text-body">{new Date(o.createdAt).toLocaleDateString("en-GB", { timeZone: "Asia/Beirut", day: "numeric", month: "long", year: "numeric" })}</p>
        <p className="mt-3 text-[17px] text-fg" data-testid="status-line">
          {String(statusLine)}
        </p>
        {o.isTest ? (
          <p className="body-lg mt-3">{t.testNote}</p>
        ) : (
          <p className="body-lg mt-3">
            <span className="text-fg">{t.line}</span> {o.firstName ? `${o.firstName}, ${t.sub.charAt(0).toLowerCase()}${t.sub.slice(1)}` : t.sub}
          </p>
        )}

        <section className="glass mt-8 phone:mt-6 p-5 phone:p-4 md:p-8" aria-label="Your order">
          <ul className="divide-y divide-white/10">
            {o.items.map((i) => {
              const prod = cat.products.find((p) => p.name === i.name);
              const shot = prod && packshot(prod);
              return (
                <li key={i.name} className="flex items-center gap-3 py-3">
                  {shot ? <CartThumb src={thumbUrl(shot.src)} alt={shot.alt} name={prod.name} glow={prod.glow} width={56} /> : null}
                  <span className="min-w-0 flex-1">
                    <span className="block text-[18px] text-fg">{i.name}</span>
                    <span className="block text-[15px] text-body">
                      {SACHETS_PER_POUCH} sachets · qty {i.qty}
                    </span>
                  </span>
                  <span className="text-[18px]">{money(i.unitPrice * i.qty)}</span>
                </li>
              );
            })}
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
            <div className="flex justify-between pt-1">
              <dt>Payment</dt>
              <dd>{o.cod ? "Cash on delivery" : "—"}</dd>
            </div>
          </dl>
        </section>

        <div className="mt-8 phone:mt-6 space-y-3">
          {canOrder && !o.isTest && (
            <ReorderButtons
              token={token}
              labels={{ again: t.again, different: t.different, added: t.reorderAdded, none: t.reorderNone, missing: t.reorderMissing("{names}") }}
            />
          )}
          {!o.isTest && (
            <a href={wa} target="_blank" rel="noopener noreferrer" className="btn btn-dark btn-block">
              {t.whatsapp}
            </a>
          )}
        </div>
      </div>
    </main>
  );
}
