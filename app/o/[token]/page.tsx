import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { getCatalog } from "@/lib/catalog";
import { ipFromHeaders } from "@/lib/client-ip";
import { money } from "@/lib/format";
import { orderRef } from "@/lib/order-ref";
import { publicOrderByToken } from "@/lib/order-public";
import { rateCount, rateHit, rateLimit } from "@/lib/rate-limit";
import { waLink } from "@/lib/phone";
import { copy } from "@/config/copy";
import { SACHETS_PER_POUCH } from "@/config/site";
import { packshot } from "@/config/products";
import { thumbUrl } from "@/lib/thumb";
import { Blobs } from "@/components/Blobs";
import { CartThumb } from "@/components/CartThumb";

export const dynamic = "force-dynamic";
export const metadata = { title: "Your order", robots: { index: false, follow: false, nocache: true, noarchive: true } };

const when = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("en-GB", { timeZone: "Asia/Beirut", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "";

/**
 * The customer's private order page, opened by the QR code on the invoice and packing slip (and the email link). Found ONLY by the order's token.
 * Shows the customer's first name, a masked phone number and the delivery AREA; never the street address, landmark, note, email or full phone.
 * Public and reachable in maintenance mode (lib/site-mode.ts), never cached or indexed, rate limited per IP, one generic answer for a wrong token.
 */
export default async function CustomerOrderPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const ip = ipFromHeaders(await headers());
  if (rateCount(`o-view:miss:${ip}`) >= 30 || !rateLimit(`o-view:all:${ip}`, 120, 60_000)) notFound(); // guessing and hammering are locked out
  const o = publicOrderByToken(token);
  if (!o) {
    rateHit(`o-view:miss:${ip}`, 60_000);
    notFound();
  }
  const cat = await getCatalog();
  const t = copy().order.page;
  const ref = orderRef(o.number);
  const wa = waLink(cat.store.whatsapp, `Hi MIEL+, this is ${o.firstName || "a customer"}. About my order ${ref}.`);
  const endedLabel = o.ended ? (t.steps as Record<string, string>)[o.ended.status] ?? o.ended.status : null;

  return (
    <main className="relative isolate min-h-screen overflow-x-clip">
      <Blobs spots={[{ x: "-10%", y: "0%" }, { x: "62%", y: "35%", delay: -9 }]} />
      <div className="mx-auto max-w-2xl px-5 pb-24 pt-10 md:px-8 md:pt-14">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/miel-full.png" alt="MIEL+" width={1051} height={228} className="mb-8 h-10 w-auto" />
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
        {o.isTest ? (
          <p className="body-lg mt-4">{t.testNote}</p>
        ) : (
          <p className="body-lg mt-4">
            <span className="text-fg">{t.line}</span>
            {!o.ended && !o.steps[3].done && (o.firstName ? ` ${o.firstName}, ${t.sub.charAt(0).toLowerCase()}${t.sub.slice(1)}` : ` ${t.sub}`)}
          </p>
        )}

        <section className="glass mt-8 p-5 md:p-8" aria-label="Order status" data-testid="tracker">
          <ol className="space-y-4">
            {o.steps.map((s) => (
              <li key={s.key} className="flex items-center gap-4" data-step={s.key} data-done={s.done ? "true" : "false"}>
                <span
                  aria-hidden="true"
                  className={`grid h-8 w-8 shrink-0 place-items-center rounded-full border-2 text-[15px] font-bold ${s.done ? "border-acid bg-acid text-[#14120f]" : "border-white/25 text-transparent"}`}
                >
                  ✓
                </span>
                <span className="min-w-0 flex-1">
                  <span className={`block text-[18px] ${s.done ? "text-fg" : "text-body"}`}>
                    {t.steps[s.key]}
                    {s.current && <span className="mono ml-3 !text-[13px]">NOW</span>}
                  </span>
                </span>
                <span className="text-[15px] text-body">{s.done ? when(s.at) : ""}</span>
              </li>
            ))}
            {o.ended && (
              <li className="flex items-center gap-4" data-step="ended">
                <span aria-hidden="true" className="grid h-8 w-8 shrink-0 place-items-center rounded-full border-2 border-[#ff8aa0] bg-[#ff8aa0] text-[15px] font-bold text-[#14120f]">
                  ×
                </span>
                <span className="min-w-0 flex-1 text-[18px] text-fg">{endedLabel}</span>
                <span className="text-[15px] text-body">{when(o.ended.at)}</span>
              </li>
            )}
          </ol>
        </section>

        <section className="glass mt-6 p-5 md:p-8" aria-label="Your order">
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
              <dd className="display accent text-[30px]">{money(o.total)}</dd>
            </div>
          </dl>
          {o.cod && !o.ended && !o.steps[3].done && (
            <p className="mt-4 rounded-2xl bg-white/6 p-4 text-[17px] text-fg" data-testid="cod-line">
              {t.cod(money(o.total))}
            </p>
          )}
        </section>

        <section className="glass mt-6 grid grid-cols-1 gap-4 p-5 sm:grid-cols-2 md:p-8" aria-label="Delivery">
          <div>
            <p className="mono">{t.area}</p>
            <p className="mt-1 text-[18px] text-fg">{o.area}</p>
          </div>
          {o.phoneMasked && (
            <div>
              <p className="mono">{t.phone}</p>
              <p className="mt-1 text-[18px] text-fg">{o.phoneMasked}</p>
            </div>
          )}
        </section>

        <div className="mt-8 flex flex-col gap-3 md:flex-row">
          {!o.isTest && (
            <a href={wa} target="_blank" rel="noopener noreferrer" className="btn btn-dark">
              {t.whatsapp}
            </a>
          )}
          <a href={cat.lineupHref} className="btn">
            {t.again}
          </a>
        </div>
      </div>
    </main>
  );
}
