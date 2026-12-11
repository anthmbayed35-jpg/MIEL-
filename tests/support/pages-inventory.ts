import fs from "node:fs";
import path from "node:path";
import { ROOT } from "./e2e-env";
import { one, query } from "./e2e-db";

/**
 * The page inventory, built from the app directory (never a hand-kept list): every public route, every admin page with its dynamic
 * segments filled from the seeded database. docs/MOBILE-AUDIT.md lists it; tests/e2e/mobile.spec.ts audits every entry.
 */
function walkPages(base: string, rel: string): string[] {
  const out: string[] = [];
  const walk = (dir: string) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name === "page.tsx") out.push("/" + path.relative(path.join(ROOT, "app"), dir).split(path.sep).filter((s) => !/^\(.*\)$/.test(s)).join("/"));
    }
  };
  walk(path.join(ROOT, "app", rel || base));
  return out.map((u) => (u === "/" ? "/" : u.replace(/\/$/, "")));
}

/** Every route that has a page.tsx outside /admin (dynamic segments left as [param]). */
export function publicRoutes(): string[] {
  const out: string[] = [];
  const top = path.join(ROOT, "app");
  for (const e of fs.readdirSync(top, { withFileTypes: true })) {
    if (!e.isDirectory() || e.name === "admin" || e.name.startsWith("_") || e.name === "api") continue;
    out.push(...walkPages(top, e.name));
  }
  if (fs.existsSync(path.join(top, "page.tsx"))) out.push("/");
  return [...new Set(out)].sort();
}

export function adminRoutes(): string[] {
  return [...new Set(walkPages(path.join(ROOT, "app"), "admin"))].sort();
}

/** Admin pages ready to visit: dynamic ids filled from the database; sign-in pages and pages that need a token are handled separately. */
export function adminPages(): string[] {
  const order = one<{ id: string }>("SELECT id FROM orders ORDER BY created_at DESC LIMIT 1")?.id ?? "none";
  const product = one<{ id: string }>("SELECT id FROM products LIMIT 1")?.id ?? "none";
  const customer = one<{ id: string }>("SELECT id FROM customers LIMIT 1")?.id ?? "none";
  const affiliate = one<{ id: string }>("SELECT id FROM affiliates LIMIT 1")?.id ?? "none";
  const policy = one<{ id: string }>("SELECT id FROM policy_pages WHERE slug = 'shipping'")?.id ?? "none";
  const fill = (u: string) => (u === "/admin/affiliates/[id]" ? `/admin/affiliates/${affiliate}` : u === "/admin/orders/[id]" ? `/admin/orders/${order}` : u === "/admin/products/[id]" ? `/admin/products/${product}` : u === "/admin/policies/[id]" ? `/admin/policies/${policy}` : u === "/admin/customers/[id]" ? `/admin/customers/${customer}` : u);
  const skip = new Set(["/admin/login", "/admin/forgot", "/admin/set-password", "/admin/mfa", "/admin/change-password", "/admin/print", "/admin/storefront"]);
  const urls = adminRoutes().map(fill).filter((u) => !skip.has(u) && !u.includes("[") && !u.endsWith("/none"));
  urls.push("/admin/affiliates/list?status=active", `/admin/print?type=packing&ids=${order}`, `/admin/print?type=invoice&ids=${order}`, "/admin/orders?status=delivered", "/admin/orders?q=E2E");
  return [...new Set(urls)].sort();
}

export const productSlugs = () => query<{ slug: string }>("SELECT slug FROM products WHERE status = 'active' ORDER BY sort").map((r) => r.slug);
export const orderToken = () => one<{ public_token: string }>("SELECT public_token FROM orders WHERE public_token IS NOT NULL ORDER BY created_at DESC LIMIT 1")?.public_token ?? null;
