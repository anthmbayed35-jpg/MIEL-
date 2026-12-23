import Link from "next/link";
import { PolicyShell } from "@/components/policy/PolicyShell";
import { fmtDate, listPublishedPolicies, policyHref } from "@/lib/policies";

export const dynamic = "force-dynamic";
export const metadata = { title: "Policies", description: "Shipping, returns, privacy, terms, cookies and health and safety information for MIEL+.", alternates: { canonical: "/policies" } };

/** /policies: every published page in one list. Open in maintenance mode. */
export default async function PoliciesIndex() {
  const pages = listPublishedPolicies();
  return (
    <PolicyShell back={{ href: "/", label: "← HOME" }}>
      <h1 className="display h-section mt-4">Policies</h1>
      <p className="body-lg mt-4">How delivery, returns, privacy and safety work at MIEL+. Short and plain.</p>
      <ul className="mt-8 phone:mt-6 grid grid-cols-1 gap-3 md:grid-cols-2" data-testid="policy-index">
        {pages.map((p) => (
          <li key={p.id}>
            <Link href={policyHref(p.slug)} className="glass glass-hover flex min-h-[72px] flex-col justify-center rounded-2xl p-5 phone:p-4">
              <span className="display text-[20px]">{p.title}</span>
              <span className="mono mt-1 !text-[13px] !text-body">Updated {fmtDate(p.updatedAt)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </PolicyShell>
  );
}
