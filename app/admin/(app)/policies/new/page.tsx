import { requirePerm } from "@/lib/auth";
import { policyTabs } from "@/lib/admin-tabs";
import { unreadMessages } from "@/lib/policies";
import { ActionForm, SubmitButton } from "@/components/admin/ActionForm";
import { Card, Field, PageHeader } from "@/components/admin/ui";
import { SubNav } from "@/components/admin/SubNav";
import { createPolicy } from "../actions";

export const metadata = { title: "New policy page" };

/** A custom page: title, address, text. It opens in the editor (with the toolbar and the preview) after it is created. */
export default async function NewPolicy() {
  const admin = await requirePerm("content.manage");
  return (
    <>
      <PageHeader eyebrow="Policies" title="New page" />
      <SubNav items={policyTabs(unreadMessages())} role={admin.role} />
      <Card>
        <ActionForm action={createPolicy} className="space-y-5">
          <Field label="Title"><input name="title" required maxLength={120} className="a-input" /></Field>
          <Field label="Page address" hint="Lowercase letters, numbers and dashes. The page will be at /policies/your-address.">
            <input name="slug" required maxLength={60} placeholder="gift-cards" pattern="[a-z0-9]+(-[a-z0-9]+)*" className="a-input" />
          </Field>
          <Field label="Text" hint="Start a line with ## for a heading and - for a bullet. You get the full editor after you create the page.">
            <textarea name="body" rows={10} required className="a-input min-h-[220px] !text-[16px]" />
          </Field>
          <label className="flex min-h-12 items-center gap-3 text-[16px] text-fg">
            <input type="checkbox" name="published" className="h-6 w-6 accent-[#DAFC69]" />
            Published (shown on the site and in the footer)
          </label>
          <SubmitButton variant="lime">Create page</SubmitButton>
        </ActionForm>
      </Card>
    </>
  );
}
