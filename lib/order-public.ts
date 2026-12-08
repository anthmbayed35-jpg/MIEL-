import "server-only";
import { getEngine } from "./db";
import { TOKEN_RE } from "./order-link";

/** "+96170555859" -> "+961 ** *** 859": only the last three digits ever reach the customer page. */
export function maskPhone(phone: string | null | undefined): string {
  const d = String(phone ?? "").replace(/\D/g, "");
  if (d.length < 6) return "";
  const last = d.slice(-3);
  return d.startsWith("961") ? `+961 ** *** ${last}` : `*** ${last}`;
}

export type TrackStep = { key: "placed" | "confirmed" | "out_for_delivery" | "delivered"; at: string | null; done: boolean; current: boolean };
export type PublicOrder = {
  /** when the order was delivered (a status line on the QR page) */
  deliveredAt: string | null;
  /** the amount the courier collects (cash on delivery, not yet delivered or ended), else null */
  payDue: number | null;
  number: number;
  isTest: boolean;
  createdAt: string;
  firstName: string;
  status: string;
  /** cancelled / refused / returned end the tracker instead of "delivered". */
  ended: { status: string; at: string | null } | null;
  steps: TrackStep[];
  items: { name: string; qty: number; unitPrice: number }[];
  subtotal: number;
  discount: number;
  shipping: number;
  total: number;
  cod: boolean;
  area: string;
  phoneMasked: string;
};

const RANK: Record<string, number> = { draft: 0, new: 0, confirmed: 1, packed: 1, out_for_delivery: 2, delivered: 3 };
const STEP_STATUSES = [["placed", ["new", "draft"]], ["confirmed", ["confirmed", "packed"]], ["out_for_delivery", ["out_for_delivery"]], ["delivered", ["delivered"]]] as const;

/**
 * What the CUSTOMER may see of their own order, found only by its private token. The query selects only these fields: no street address, landmark,
 * note, email, full phone number, internal ids, partner, tracking or admin data, and never another order.
 */
export function publicOrderByToken(token: string, kind: "qr" | "track" = "qr"): PublicOrder | null {
  if (!TOKEN_RE.test(token)) return null;
  const column = kind === "track" ? "o.tracking_token" : "o.public_token"; // two separate tokens: the QR code's and the tracking page's
  const sqlite = getEngine().sqlite;
  const o = sqlite
    .prepare(
      `SELECT o.id, o.order_number, o.status, o.is_test, o.created_at, o.delivered_at, o.payment_method, o.subtotal_cents, o.discount_total_cents,
              o.shipping_fee_cents, o.total_cents, o.region, o.district, o.region_name, c.name, c.phone
       FROM orders o LEFT JOIN customers c ON c.id = o.customer_id WHERE ${column} = ?`,
    )
    .get(token) as Record<string, string | number | null> | undefined;
  if (!o || o.status === "draft") return null;
  const events = sqlite.prepare("SELECT to_status, created_at FROM order_events WHERE order_id = ? AND to_status IS NOT NULL ORDER BY created_at ASC").all(o.id) as { to_status: string; created_at: string }[];
  const firstAt = (statuses: readonly string[]) => events.find((e) => statuses.includes(e.to_status))?.created_at ?? null;
  const status = String(o.status);
  const ended = ["cancelled", "refused", "returned"].includes(status) ? { status, at: firstAt([status]) } : null;
  const reached = ended ? Math.max(0, ...events.map((e) => RANK[e.to_status] ?? 0)) : (RANK[status] ?? 0);
  const steps: TrackStep[] = STEP_STATUSES.map(([key, sts], i) => ({
    key,
    at: key === "placed" ? String(o.created_at) : key === "delivered" ? (o.delivered_at ? String(o.delivered_at) : firstAt(sts)) : firstAt(sts),
    done: i <= reached,
    current: !ended && i === reached,
  }));
  const items = sqlite.prepare("SELECT name, qty, unit_price_cents FROM order_items WHERE order_id = ?").all(o.id) as { name: string; qty: number; unit_price_cents: number }[];
  const area = [o.region_name, o.district].map((x) => String(x ?? "").trim()).find(Boolean) || String(o.region ?? "").trim();
  return {
    number: Number(o.order_number),
    deliveredAt: o.delivered_at ? String(o.delivered_at) : null,
    payDue: String(o.payment_method) === "cod" && !ended && status !== "delivered" ? Number(o.total_cents) / 100 : null,
    isTest: !!o.is_test,
    createdAt: String(o.created_at),
    firstName: String(o.name ?? "").trim().split(/\s+/)[0] ?? "",
    status,
    ended,
    steps,
    items: items.map((i) => ({ name: i.name, qty: i.qty, unitPrice: i.unit_price_cents / 100 })),
    subtotal: Number(o.subtotal_cents) / 100,
    discount: Number(o.discount_total_cents) / 100,
    shipping: Number(o.shipping_fee_cents) / 100,
    total: Number(o.total_cents) / 100,
    cod: String(o.payment_method) === "cod",
    area,
    phoneMasked: maskPhone(String(o.phone ?? "")),
  };
}
