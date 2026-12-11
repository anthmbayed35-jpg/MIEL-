import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePerm } from "@/lib/auth";
import { fmtDate, getPolicyById, listVersions, placeholderValues, policyHref, unreadMessages } from "@/lib/policies";
import { policyTabs } from "@/lib/admin-tabs";
import { ActionForm, SubmitButton } from "@/components/admin/ActionForm";
import { Card, PageHeader, SectionTitle } from "@/components/admin/ui";
import { SubNav } from "@/components/admin/SubNav";
import { PolicyEditor } from "@/components/admin/PolicyEditor";
import { markPolicyReviewed, resetPolicy, restorePolicyVersion, savePolicy } from "../actions";

export const metadata = { title: "Edit policy page" };

/** The editor of one page: title, text with a toolbar and a live preview, Published, Save, Reset to default (built-ins) and the last 10 saved versions. */
export default async function PolicyEditorPage({ params }: { params: Promise<{ id: string }> }) {
  const admin = await requirePerm("content.manage");
  const { id } = await params;
  const page = getPolicyById(id);
  if (!page) notFound();
  const versions = listVersions(id);
  const values = placeholderValues(page.updatedAt);
  return (
    <>
      <PageHeader eyebrow={`Policies · ${policyHref(page.slug)}`} title={page.title} actions={page.published ? <Link href={policyHref(page.slug)} target="_blank" className="pill-btn pill-glass">View page</Link> : undefined}>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className={`status ${page.published ? "st-delivered" : "st-cancelled"}`}>{page.published ? "Published" : "Hidden"}</span>
          {page.draftReview && <span className="rounded-full bg-[#fcd34d] px-3 py-1 text-[13px] font-bold text-black" data-testid="draft-badge">DRAFT: review before launch</span>}
          <span className="text-[14px] text-muted">Last updated {fmtDate(page.updatedAt)}</span>
        </div>
      </PageHeader>
      <SubNav items={policyTabs(unreadMessages())} role={admin.role} />

      {page.draftReview && (
        <Card flat className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <p className="max-w-xl text-[16px] text-fg">This text is a draft written for you. Read it, change what is not right for your business, then mark it as reviewed. Only you see this badge.</p>
          <ActionForm action={markPolicyReviewed} className="contents">
            <input type="hidden" name="id" value={page.id} />
            <SubmitButton variant="lime">Mark as reviewed</SubmitButton>
          </ActionForm>
        </Card>
      )}

      <Card>
        <ActionForm action={savePolicy} className="space-y-5">
          <input type="hidden" name="id" value={page.id} />
          <input type="hidden" name="version" value={page.version} />
          <PolicyEditor initialTitle={page.title} initialBody={page.body} slug={page.slug} locked={page.builtin} values={values} />
          <label className="flex min-h-12 items-center gap-3 text-[16px] text-fg">
            <input type="checkbox" name="published" defaultChecked={page.published} className="h-6 w-6 accent-[#DAFC69]" />
            Published (shown on the site, in the footer and in the menu)
          </label>
          <SubmitButton variant="lime">Save</SubmitButton>
        </ActionForm>
      </Card>

      {page.builtin && (
        <Card className="mt-5">
          <SectionTitle>Reset to default</SectionTitle>
          <p className="text-[15px] text-body">Puts the original draft text back. What you have now stays in the saved versions below.</p>
          <ActionForm action={resetPolicy} className="mt-3">
            <input type="hidden" name="id" value={page.id} />
            <SubmitButton variant="glass" confirm="Reset this page to the default text? Your current text stays in the saved versions.">Reset to default</SubmitButton>
          </ActionForm>
        </Card>
      )}

      <Card className="mt-5">
        <SectionTitle>Saved versions</SectionTitle>
        <p className="mb-3 text-[15px] text-body">The last {versions.length} saves (up to 10). Restoring one saves it as the newest version.</p>
        <ul className="divide-y divide-white/10" data-testid="versions">
          {versions.map((v, i) => (
            <li key={v.id} className="flex flex-col gap-3 py-3 md:flex-row md:items-center md:justify-between">
              <div className="min-w-0">
                <p className="text-[16px] text-fg">
                  {new Date(v.createdAt).toLocaleString("en-GB", { timeZone: "Asia/Beirut", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}
                  {i === 0 && <span className="status st-delivered ml-2">Current</span>}
                </p>
                <p className="text-[13px] text-muted">{v.savedBy || "—"}{v.note ? ` · ${v.note}` : ""}</p>
              </div>
              {i > 0 && (
                <ActionForm action={restorePolicyVersion} className="contents">
                  <input type="hidden" name="id" value={page.id} />
                  <input type="hidden" name="versionId" value={v.id} />
                  <SubmitButton variant="glass" confirm="Restore this version? It becomes the current text.">Restore</SubmitButton>
                </ActionForm>
              )}
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
