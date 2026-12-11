import { requirePerm } from "@/lib/auth";
import { listMessages, unreadMessages } from "@/lib/policies";
import { policyTabs } from "@/lib/admin-tabs";
import { waLink } from "@/lib/phone";
import { ActionForm, SubmitButton } from "@/components/admin/ActionForm";
import { Card, Empty, PageHeader } from "@/components/admin/ui";
import { SubNav } from "@/components/admin/SubNav";
import { setMessageReadAction } from "../actions";

export const metadata = { title: "Messages" };

/** Messages from the contact form, newest first, with a read / unread mark. Nothing is emailed: this list is where they arrive. */
export default async function MessagesPage() {
  const admin = await requirePerm("content.manage");
  const messages = listMessages();
  const unread = unreadMessages();
  return (
    <>
      <PageHeader eyebrow="Policies" title="Messages" />
      <SubNav items={policyTabs(unread)} role={admin.role} />
      {messages.length === 0 ? (
        <Card><Empty title="No messages yet." hint="Messages from the Contact page show up here." /></Card>
      ) : (
        <ul className="space-y-3" data-testid="messages">
          {messages.map((m) => (
            <li key={m.id}>
              <Card className={m.isRead ? "" : "!border-acid/50"}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 text-[18px] text-fg">
                      {!m.isRead && <span className="status st-new" data-testid="unread-badge">Unread</span>}
                      <span className="[overflow-wrap:anywhere]">{m.name}</span>
                    </p>
                    <p className="mt-1 text-[13px] text-muted">{new Date(m.createdAt).toLocaleString("en-GB", { timeZone: "Asia/Beirut", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}</p>
                  </div>
                  <ActionForm action={setMessageReadAction} className="contents">
                    <input type="hidden" name="id" value={m.id} />
                    <input type="hidden" name="read" value={m.isRead ? "0" : "1"} />
                    <SubmitButton variant="glass">{m.isRead ? "Mark unread" : "Mark read"}</SubmitButton>
                  </ActionForm>
                </div>
                <p className="mt-3 whitespace-pre-wrap text-[16px] text-body [overflow-wrap:anywhere]">{m.message}</p>
                {m.phone && (
                  <div className="mt-3 flex flex-wrap gap-3">
                    <a href={`tel:${m.phone}`} className="pill-btn pill-glass">{m.phone}</a>
                    <a href={waLink(m.phone, `Hi ${m.name.split(" ")[0]}, it's MIEL+. Thanks for your message.`)} target="_blank" rel="noopener noreferrer" className="pill-btn pill-glass">WhatsApp reply</a>
                  </div>
                )}
              </Card>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
