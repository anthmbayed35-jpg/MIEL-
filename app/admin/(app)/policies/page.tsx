import Link from "next/link";
import { requirePerm } from "@/lib/auth";
import { fmtDate, listPolicies, missingBusinessDetails, policyHref, unreadMessages } from "@/lib/policies";
import { policyTabs } from "@/lib/admin-tabs";
import { ActionForm, SubmitButton } from "@/components/admin/ActionForm";
import { Card, PageHeader, PillLink } from "@/components/admin/ui";
import { SubNav } from "@/components/admin/SubNav";
import { togglePublished } from "./actions";

export const metadata = { title: "Policies" };

/** The list of policy pages: last updated, the Published switch, the DRAFT badge until reviewed. Works on a phone (cards). */
export default async function PoliciesAdmin() {
  const admin = await requirePerm("content.manage");
  const pages = listPolicies();
  const missing = missingBusinessDetails();
  return (
    <>
      <PageHeader eyebrow="Storefront" title="Policies" actions={<PillLink href="/admin/policies/new" variant="lime">+ New page</PillLink>} />
      <SubNav items={policyTabs(unreadMessages())} role={admin.role} />
      {missing.length > 0 && (
        <div className="mb-5 rounded-3xl border border-[#fcd34d]/50 bg-[#fcd34d]/10 p-5" role="alert" data-testid="business-warning">
          <p className="display text-[18px]">Fill in your business details</p>
          <p className="mt-2 text-[16px] text-body">Published pages use details that are still empty, so some lines are hidden for now: {missing.map((m) => m.label).join(", ")}.</p>
          <Link href="/admin/settings#business" className="pill-btn pill-lime mt-3">Open business details</Link>
        </div>
      )}
      <p className="mb-5 max-w-2xl text-[16px] text-body">These pages are public and in the footer and the menu. Pages marked DRAFT are written for you to review before launch.</p>
      <ul className="space-y-3" data-testid="policy-list">
        {pages.map((p) => (
          <li key={p.id}>
            <Card className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <Link href={`/admin/policies/${p.id}`} className="display inline-flex min-h-12 items-center text-[20px] underline-offset-4 hover:underline">{p.title}</Link>
                  {p.draftReview && <span className="rounded-full bg-[#fcd34d] px-3 py-1 text-[13px] font-bold text-black" data-testid="draft-badge" title="DRAFT: review before launch">DRAFT: review before launch</span>}
                  {!p.builtin && <span className="status st-new">Custom</span>}
                </div>
                <p className="mt-1 text-[14px] text-muted">
                  {policyHref(p.slug)} · Last updated {fmtDate(p.updatedAt)} · {p.published ? "Published" : "Hidden"}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <ActionForm action={togglePublished} className="contents">
                  <input type="hidden" name="id" value={p.id} />
                  <input type="hidden" name="to" value={p.published ? "0" : "1"} />
                  <SubmitButton variant={p.published ? "lime" : "glass"}>{p.published ? "Published ✓" : "Publish"}</SubmitButton>
                </ActionForm>
                <PillLink href={`/admin/policies/${p.id}`} variant="glass">Edit</PillLink>
              </div>
            </Card>
          </li>
        ))}
      </ul>
    </>
  );
}
