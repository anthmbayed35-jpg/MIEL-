import { notFound } from "next/navigation";
import { requirePerm } from "@/lib/auth";
import { orderDetail } from "@/lib/queries";
import { PrintButton } from "@/components/admin/PrintButton";
import { copy } from "@/config/copy";
import { customerOrderUrl, ensureOrderToken } from "@/lib/order-link";
import { getPrintBranding } from "@/lib/print-branding";
import { qrSvg } from "@/lib/qr";

export const metadata = { title: "Print" };

/** Printable packing slips / invoices (one page per order). Browser "Save as PDF" works too. */
export default async function PrintPage({ searchParams }: { searchParams: Promise<{ ids?: string; type?: string }> }) {
  await requirePerm("orders.read");
  const sp = await searchParams;
  const ids = (sp.ids ?? "").split(",").filter(Boolean).slice(0, 60);
  const invoice = sp.type === "invoice";
  const docs = (await Promise.all(ids.map((id) => orderDetail(id)))).filter((d): d is NonNullable<typeof d> => !!d);
  if (!docs.length) notFound();
  const brand = getPrintBranding();
  const scan = copy().order.page.print.scan;
  // one QR code per order, from its own private token (a URL is never printed as text)
  const qrs = await Promise.all(docs.map((d) => qrSvg(customerOrderUrl(ensureOrderToken(String(d.order.id))))));

  return (
    <div className="fixed inset-0 z-[100] overflow-auto bg-neutral-200 text-black">
      <div className="no-print sticky top-0 z-10 flex items-center justify-between bg-black px-5 py-3 text-white">
        <span className="text-[15px]">{docs.length} {invoice ? "invoice" : "packing slip"}{docs.length === 1 ? "" : "s"}</span>
        <PrintButton />
      </div>
      <div className="print-area mx-auto max-w-[800px] space-y-6 p-4 print:space-y-0">
        {docs.map(({ order: o, items, customer }, n) => (
          <section key={o.id} className="break-after-page bg-white p-8 text-[14px] leading-relaxed shadow print:shadow-none">
            <div className="flex items-start justify-between border-b-2 border-black pb-4">
              <div className="min-w-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={brand.logo} alt="MIEL+" data-testid="print-logo" style={{ height: "11mm", width: "auto", maxWidth: "100%" }} />
                <p className="mt-1 text-[13px] uppercase tracking-widest [overflow-wrap:anywhere] print:text-[11px]">{brand.tagline}</p>
              </div>
              <div className="text-right">
                <p className="text-[22px] font-bold">{invoice ? "INVOICE" : "PACKING SLIP"}</p>
                <p>Order #{o.order_number}</p>
                <p>{new Date(o.created_at).toLocaleDateString("en-GB", { timeZone: "Asia/Beirut", day: "numeric", month: "long", year: "numeric" })}</p>
              </div>
            </div>
            <div className="mt-5 grid grid-cols-2 gap-6">
              <div className="min-w-0">
                <p className="text-[13px] font-bold uppercase tracking-widest">Deliver to</p>
                <p className="text-[16px] font-semibold">{customer?.name}</p>
                <p className="break-words [overflow-wrap:anywhere]">{customer?.phone}</p>
                <p className="break-words [overflow-wrap:anywhere]">{o.region && !String(o.address).includes(String(o.region)) ? `${o.address}, ${o.region}` : o.address}</p>
              </div>
              <div className="min-w-0 text-right">
                <p className="text-[13px] font-bold uppercase tracking-widest">Payment</p>
                <p className="font-semibold">Cash on delivery</p>
                {!o.cod_collected && <p className="text-[18px] font-bold">Collect ${Number(o.cod_amount_due).toFixed(2)}</p>}
                {o.cod_collected && <p>Paid</p>}
                {o.tracking_number && <p className="[overflow-wrap:anywhere]">Tracking: {o.tracking_number}</p>}
              </div>
            </div>
            <table className="mt-6 w-full border-collapse">
              <thead>
                <tr className="border-b-2 border-black text-left text-[13px] uppercase tracking-widest">
                  <th className="py-2">Item</th><th className="py-2 text-center">Qty</th>{invoice && <><th className="py-2 text-right">Price</th><th className="py-2 text-right">Total</th></>}
                </tr>
              </thead>
              <tbody>
                {items.map((i) => (
                  <tr key={i.id} className="border-b border-neutral-300">
                    <td className="py-2 font-semibold [overflow-wrap:anywhere]">{i.name}<span className="font-normal text-neutral-600"> · 12 sachets</span></td>
                    <td className="py-2 text-center">{i.qty}</td>
                    {invoice && <><td className="py-2 text-right">${Number(i.unit_price).toFixed(2)}</td><td className="py-2 text-right">${(i.qty * Number(i.unit_price)).toFixed(2)}</td></>}
                  </tr>
                ))}
              </tbody>
            </table>
            {invoice && (
              <dl className="ml-auto mt-4 w-64 space-y-1">
                <div className="flex justify-between"><dt>Subtotal</dt><dd>${Number(o.subtotal).toFixed(2)}</dd></div>
                {Number(o.discount_total) > 0 && <div className="flex justify-between"><dt>Discount {o.discount_code}</dt><dd>−${Number(o.discount_total).toFixed(2)}</dd></div>}
                <div className="flex justify-between"><dt>Delivery</dt><dd>{Number(o.shipping_fee) ? `$${Number(o.shipping_fee).toFixed(2)}` : "Free"}</dd></div>
                <div className="flex justify-between border-t-2 border-black pt-1 text-[18px] font-bold"><dt>Total (USD)</dt><dd>${Number(o.total).toFixed(2)}</dd></div>
              </dl>
            )}
            {o.customer_notes && <p className="mt-6 border border-black p-3 [overflow-wrap:anywhere]"><b>Customer note:</b> {o.customer_notes}</p>}
            <div className="qr-block mt-10 flex items-end justify-between gap-6">
              <p className="min-w-0 flex-1 text-[13px] uppercase tracking-widest">Fuel the grind. Thank you for ordering from MIEL+.</p>
              <div className="shrink-0 text-center" style={{ width: "34mm" }} data-testid="order-qr">
                <div style={{ width: "29mm", height: "29mm", margin: "0 auto" }} className="[&>svg]:h-full [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: qrs[n] }} />
                <p className="mt-1 text-[13px] font-bold uppercase leading-tight tracking-wider print:text-[9px]">{scan}</p>
              </div>
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
