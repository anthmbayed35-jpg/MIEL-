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
export const metadata = { title: "Track your order", robots: { index: false, follow: false, nocache: true, noarchive: true } };

const when = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("en-GB", { timeZone: "Asia/Beirut", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "";

/**
 * The customer's tracking page, opened from the confirmation screen, the email or a WhatsApp update. Found ONLY by the order's tracking token (a separate
 * token from the QR code's). Timeline with the time of each step, the items, the delivery AREA and the amount to pay on delivery; no street address, note,
 * email or full phone. Never cached or indexed, rate limited per IP, one generic answer for a wrong token. Open in maintenance mode.
 */
export default async function TrackingPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const ip = ipFromHeaders(await headers());
  if (rateCount(`t-view:miss:${ip}`) >= 30 || !rateLimit(`t-view:all:${ip}`, 120, 60_000)) notFound();
  const o = publicOrderByToken(token, "track");
  if (!o) {
    rateHit(`t-view:miss:${ip}`, 60_000);
    notFound();
  }
  const cat = await getCatalog();
  const c = copy().order.page;
  const t = c.track;
  const ref = orderRef(o.number);
  const wa = waLink(cat.store.whatsapp, `Hi MIEL+, this is ${o.firstName || "a customer"}. About my order ${ref}.`);
  const endedLabel = o.ended ? (c.steps as Record<string, string>)[o.ended.status] ?? o.ended.status : null;

  return (
    <main className="relative isolate overflow-x-clip">
      <Blobs spots={[{ x: "-10%", y: "0%" }, { x: "62%", y: "35%", delay: -9 }]} />
      <div className="mx-auto max-w-2xl px-5 phone:px-4 pb-24 phone:pb-12 pt-10 md:px-8 md:pt-14">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/miel-full.png" alt="MIEL+" width={1051} height={228} className="mb-8 phone:mb-6 h-10 w-auto" />
        {o.isTest && (
          <p className="mono mb-4 inline-block rounded-full border border-[#fcd34d]/60 px-4 py-2 !text-[#fcd34d]" data-testid="test-label">
            {c.testLabel}
          </p>
        )}
        <p className="mono mb-2">{t.title}</p>
        <h1 className="display h-section">
          {ref}
          <span className="accent">.</span>
        </h1>
        <p className="mono mt-3 !text-body">{new Date(o.createdAt).toLocaleDateString("en-GB", { timeZone: "Asia/Beirut", day: "numeric", month: "long", year: "numeric" })}</p>
        {o.isTest && <p className="body-lg mt-3">{c.testNote}</p>}

        <section className="glass mt-8 phone:mt-6 p-5 phone:p-4 md:p-8" aria-label="Order status" data-testid="tracker">
          <ol className="space-y-4">
            {o.steps.map((s) => (
              <li key={s.key} className="flex items-center gap-4" data-step={s.key} data-done={s.done ? "true" : "false"} data-current={s.current ? "true" : "false"}>
                <span aria-hidden="true" className={`grid h-8 w-8 shrink-0 place-items-center rounded-full border-2 text-[15px] font-bold ${s.done ? "border-acid bg-acid text-[#14120f]" : "border-white/25 text-transparent"}`}>
                  ✓
                </span>
                <span className="min-w-0 flex-1">
                  <span className={`block text-[18px] ${s.done ? "text-fg" : "text-body"}`}>
                    {c.steps[s.key]}
                    {s.current && <span className="mono ml-3 !text-[13px]">NOW</span>}
                  </span>
                </span>
                <span className="text-[15px] text-body">{s.done ? when(s.at) : ""}</span>
              </li>
            ))}
            {o.ended && (
              <li className="flex items-center gap-4" data-step="ended" data-current="true">
                <span aria-hidden="true" className="grid h-8 w-8 shrink-0 place-items-center rounded-full border-2 border-[#ff8aa0] bg-[#ff8aa0] text-[15px] font-bold text-[#14120f]">
                  ×
                </span>
                <span className="min-w-0 flex-1 text-[18px] text-fg">{endedLabel}</span>
                <span className="text-[15px] text-body">{when(o.ended.at)}</span>
              </li>
            )}
          </ol>
          {o.payDue !== null && (
            <p className="mt-5 rounded-2xl bg-white/6 p-4 text-[17px] text-fg" data-testid="pay-line">
              {t.pay(money(o.payDue))}
            </p>
          )}
        </section>

        <section className="glass mt-6 p-5 phone:p-4 md:p-8" aria-label="Your items">
          <p className="mono mb-2">{t.items}</p>
          <ul className="divide-y divide-white/10">
            {o.items.map((i) => {
              const prod = cat.products.find((p) => p.name === i.name);
              const shot = prod && packshot(prod);
              return (
                <li key={i.name} className="flex items-center gap-3 py-3">
                  {shot ? <CartThumb src={thumbUrl(shot.src)} alt={shot.alt} name={prod.name} glow={prod.glow} width={48} /> : null}
                  <span className="min-w-0 flex-1">
                    <span className="block text-[18px] text-fg">{i.name}</span>
                    <span className="block text-[15px] text-body">
                      {SACHETS_PER_POUCH} sachets · qty {i.qty}
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
          <dl className="mt-3 grid grid-cols-1 gap-4 border-t border-white/10 pt-4 sm:grid-cols-2">
            <div>
              <dt className="mono">{c.area}</dt>
              <dd className="mt-1 text-[18px] text-fg">{o.area}</dd>
            </div>
            <div>
              <dt className="mono">TOTAL</dt>
              <dd className="mt-1 text-[18px] text-fg">
                {money(o.total)} · {o.cod ? "Cash on delivery" : "—"}
              </dd>
            </div>
          </dl>
        </section>

        {!o.isTest && (
          <div className="mt-8 phone:mt-6">
            <a href={wa} target="_blank" rel="noopener noreferrer" className="btn btn-block">
              {c.whatsapp}
            </a>
          </div>
        )}
      </div>
    </main>
  );
}
