import Link from "next/link";
import { whatsappUpdateHref } from "@/lib/whatsapp-updates";
import { can, requirePerm } from "@/lib/auth";
import { affiliateOptions } from "@/lib/affiliates";
import type { Row } from "@/lib/db";
import { adminTree } from "@/lib/locations";
import { listOrders, orderStatusCounts, PAGE_SIZE } from "@/lib/queries";
import { ORDER_STATUSES, STATUS_LABEL } from "@/lib/status";
import { Card, ErrorState, PageHeader, PillLink } from "@/components/admin/ui";
import { OrdersTable } from "@/components/admin/OrdersTable";

export const metadata = { title: "Orders" };

type SP = { q?: string; status?: string; pay?: string; region?: string; governorate?: string; district?: string; affiliate?: string; from?: string; to?: string; page?: string };

export default async function OrdersPage({ searchParams }: { searchParams: Promise<SP> }) {
  const admin = await requirePerm("orders.read");
  const sp = await searchParams;
  let data;
  try {
    data = await listOrders({ ...sp, page: Number(sp.page) || 1 });
  } catch (e) {
    return <ErrorState message={(e as Error).message} />;
  }
  const affiliates = can(admin.role, "affiliates.read") ? affiliateOptions() : [];
  const pages = Math.max(1, Math.ceil(data.total / PAGE_SIZE));
  const counts = orderStatusCounts();
  const tree = adminTree();
  const qs = (over: Record<string, string | number>) => {
    const p = new URLSearchParams(Object.entries({ ...sp, ...over }).filter(([, v]) => v !== undefined && v !== "") as [string, string][]);
    return `/admin/orders?${p}`;
  };
  const exportQs = new URLSearchParams(Object.entries(sp).filter(([k, v]) => v && k !== "page") as [string, string][]).toString();

  return (
    <>
      <PageHeader
        eyebrow="Every order, newest first"
        title="Orders"
        actions={
          <>
            {can(admin.role, "exports.run") && <PillLink href={`/admin/orders/export?${exportQs}`} variant="glass">Export CSV</PillLink>}
            <PillLink href="/admin/orders?status=draft" variant="glass">Drafts</PillLink>
            <PillLink href="/admin/orders/new" variant="lime">+ New order</PillLink>
          </>
        }
      />
      <nav aria-label="Orders by status" className="no-scrollbar -mx-1 mb-5 flex gap-2 overflow-x-auto px-1">
        <Link href="/admin/orders" aria-current={!sp.status ? "page" : undefined} className={`flex min-h-12 shrink-0 items-center rounded-full px-5 text-[15px] font-medium ${!sp.status ? "bg-acid !text-black" : "bg-white/8 text-body hover:text-fg"}`}>
          All
        </Link>
        {ORDER_STATUSES.filter((s) => s !== "draft").map((s) => (
          <Link key={s} href={`/admin/orders?status=${s}`} aria-current={sp.status === s ? "page" : undefined} className={`flex min-h-12 shrink-0 items-center gap-2 rounded-full px-5 text-[15px] font-medium ${sp.status === s ? "bg-acid !text-black" : "bg-white/8 text-body hover:text-fg"}`}>
            {STATUS_LABEL[s]}
            <span className={`tnum ${sp.status === s ? "" : "text-fg"}`}>{counts[s] ?? 0}</span>
          </Link>
        ))}
      </nav>
      <Card>
        <form className="mb-6 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-6" role="search">
          <input name="q" defaultValue={sp.q} placeholder="Search MP-1001, name, phone" className="a-input xl:col-span-2" aria-label="Search orders" />
          <select name="status" defaultValue={sp.status ?? ""} className="a-input" aria-label="Status">
            <option value="">All statuses</option>
            {ORDER_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
          </select>
          <select name="pay" defaultValue={sp.pay ?? ""} className="a-input" aria-label="Payment">
            <option value="">Any payment</option>
            <option value="pending">COD pending</option>
            <option value="collected">COD collected</option>
          </select>
          <select name="governorate" defaultValue={sp.governorate ?? ""} className="a-input" aria-label="Governorate">
            <option value="">All governorates</option>
            {tree.map((g) => <option key={g.id} value={g.id}>{g.name_en}</option>)}
          </select>
          <select name="district" defaultValue={sp.district ?? ""} className="a-input" aria-label="District">
            <option value="">All districts</option>
            {tree.map((g) => (
              <optgroup key={g.id} label={g.name_en}>
                {g.districts.map((d) => <option key={d.id} value={d.id}>{d.name_en}</option>)}
              </optgroup>
            ))}
          </select>
          {sp.region && <input type="hidden" name="region" value={sp.region} />}
          {affiliates.length > 0 && (
            <select name="affiliate" defaultValue={sp.affiliate ?? ""} className="a-input" aria-label="Ambassador">
              <option value="">All ambassadors</option>
              {affiliates.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.code})</option>)}
            </select>
          )}
          <div className="flex gap-2">
            <input type="date" name="from" defaultValue={sp.from} className="a-input" aria-label="From date" />
            <input type="date" name="to" defaultValue={sp.to} className="a-input" aria-label="To date" />
          </div>
          <div className="flex flex-wrap gap-2 md:col-span-2 xl:col-span-6">
            <button className="pill-btn pill-light">Apply filters</button>
            <Link href="/admin/orders" className="pill-btn pill-glass">Reset</Link>
            <span className="ml-auto self-center text-[14px] text-body">{data.total} order{data.total === 1 ? "" : "s"}</span>
          </div>
        </form>

        <OrdersTable
          rows={data.orders.map((o: Row) => ({
            id: o.id, number: o.order_number, date: o.created_at, customer: o.customer?.name ?? "—", phone: o.customer?.phone ?? "",
            region: o.region_name ? `${o.region_name}, ${o.district}` : o.district || o.region, total: Number(o.total), status: o.status, collected: !!o.cod_collected, source: o.source, test: !!o.is_test, waUpdate: whatsappUpdateHref(o as never, o.customer),
            affiliate: o.affiliate ? { id: o.affiliate.id, name: o.affiliate.name, code: o.affiliate.code, discount: Number(o.discount_amount), commission: Number(o.commission_amount), commissionStatus: o.commission_status } : undefined,
          }))}
        />

        {pages > 1 && (
          <nav className="mt-6 flex items-center justify-between" aria-label="Pagination">
            {data.page > 1 ? <Link href={qs({ page: data.page - 1 })} className="pill-btn pill-glass">← Newer</Link> : <span />}
            <span className="mono !text-body">PAGE {data.page} / {pages}</span>
            {data.page < pages ? <Link href={qs({ page: data.page + 1 })} className="pill-btn pill-glass">Older →</Link> : <span />}
          </nav>
        )}
      </Card>
    </>
  );
}
