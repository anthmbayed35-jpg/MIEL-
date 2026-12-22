import { requirePerm } from "@/lib/auth";
import { lastBackupAgeHours, listBackups } from "@/lib/backup";
import { getDb, must, type Row } from "@/lib/db";
import { versionIn } from "@/lib/versioned";
import { DEFAULT_NOTIFICATIONS, DEFAULT_STORE } from "@/config/content";
import Link from "next/link";
import { BUSINESS_FIELDS, getBusinessSetting, missingBusinessDetails } from "@/lib/policies";
import { ActionForm, SubmitButton } from "@/components/admin/ActionForm";
import { Card, Field, PageHeader, SectionTitle } from "@/components/admin/ui";
import { SETTINGS_TABS, SubNav } from "@/components/admin/SubNav";
import { getPrintBranding } from "@/lib/print-branding";
import { getTrustSetting, TRUST_MAX_LEN } from "@/lib/trust-line";
import { getMotionSetting } from "@/lib/motion";
import { copy } from "@/config/copy";
import { getUpdateTemplates, PLACEHOLDERS, UPDATE_KEYS, UPDATE_LABEL, UPDATE_MAX_LEN } from "@/lib/whatsapp-updates";
import { TrustLineEditor } from "@/components/admin/TrustLineEditor";
import { backupNow, saveNotifications, saveBusinessDetails, savePrintBranding, saveSecurity, saveTrustLine, saveWhatsappUpdates, saveStore, seedStoreAction, saveAnimations } from "./actions";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const admin = await requirePerm("settings.read");
  const db = getDb();
  const productCount = must(await db.from("products").select("id")).length;
  const rows = must(await db.from("settings").select("*")) as Row[];
  const s = (k: string) => rows.find((r) => r.key === k)?.value;
  const store = { ...DEFAULT_STORE, ...(s("store") ?? {}) };
  const notif = { ...DEFAULT_NOTIFICATIONS, ...(s("notifications") ?? {}) };
  const business = getBusinessSetting();
  const missing = missingBusinessDetails();
  const security = { require_2fa: false, ...(s("security") ?? {}) } as { require_2fa: boolean };
  const branding = getPrintBranding();
  const trust = getTrustSetting();
  const motion = getMotionSetting();
  const updates = getUpdateTemplates();
  const owner = admin.role === "owner";
  const backups = owner ? listBackups().slice(0, 5) : [];
  const backupAge = owner ? lastBackupAgeHours() : null;

  const lock = (children: React.ReactNode) => (owner ? children : <p className="text-[14px] text-muted">Only the owner can change this.</p>);

  return (
    <>
      <PageHeader eyebrow="Store configuration" title="Settings" />
      <SubNav items={SETTINGS_TABS} role={admin.role} />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card>
          <SectionTitle>Store details</SectionTitle>
          {lock(
            <ActionForm action={saveStore} className="space-y-4">
              <input type="hidden" name="version" value={versionIn(rows as never, "store")} />
              <Field label="Store name"><input name="name" defaultValue={store.name} className="a-input" /></Field>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label="Contact email"><input name="email" type="email" defaultValue={store.email} className="a-input" /></Field>
                <Field label="Contact phone"><input name="phone" defaultValue={store.phone} className="a-input" /></Field>
              </div>
              <Field label="WhatsApp number for orders" hint="Digits with country code, no +. Customers' order messages go here."><input name="whatsapp" defaultValue={store.whatsapp} inputMode="numeric" className="a-input" /></Field>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label="Instagram handle"><input name="instagram_handle" defaultValue={store.instagram_handle} className="a-input" /></Field>
                <Field label="Instagram URL"><input name="instagram_url" defaultValue={store.instagram_url} className="a-input" /></Field>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label="Currency"><input value="USD ($)" readOnly className="a-input opacity-70" /></Field>
                <Field label="Store timezone"><input value={store.timezone} readOnly className="a-input opacity-70" /></Field>
              </div>
              <label className="flex min-h-12 items-center gap-3 text-[16px] text-fg"><input type="checkbox" name="cod_enabled" defaultChecked={store.cod_enabled} className="h-6 w-6 accent-[#DAFC69]" />Accept orders (cash on delivery)</label>
              <p className="-mt-2 text-[13px] text-muted">Untick to pause online ordering, for example when you are out of stock or on holiday.</p>
              <SubmitButton variant="lime">Save store details</SubmitButton>
            </ActionForm>,
          )}
        </Card>

        <div className="space-y-5">
          {owner && (
            <Card>
              <SectionTitle>Backups</SectionTitle>
              <p className="text-[15px] text-body">The database is backed up automatically every night and the last 14 (plus 8 weekly) are kept on the volume. {backupAge === null ? "No backup yet." : `Newest backup: ${backupAge} hours ago.`}</p>
              {backups.length > 0 && <ul className="mt-3 space-y-1 text-[13px] text-muted" aria-label="Recent backups">{backups.map((b) => <li key={b.file}>{b.file} · {(b.size / 1024).toFixed(0)} KB</li>)}</ul>}
              <div className="mt-4 flex flex-wrap gap-3">
                <a href="/admin/backup/download" className="pill-btn pill-lime" download>Download backup (zip)</a>
                <ActionForm action={backupNow}><SubmitButton variant="glass">Back up now</SubmitButton></ActionForm>
              </div>
              <p className="mt-3 text-[13px] text-muted">The zip holds all customer data. Keep it private.</p>
            </Card>
          )}
          <Card>
            <SectionTitle>New-order alerts</SectionTitle>
            {lock(
              <ActionForm action={saveNotifications} className="space-y-4">
              <input type="hidden" name="version" value={versionIn(rows as never, "notifications")} />
                <label className="flex min-h-12 items-center gap-3 text-[16px] text-fg"><input type="checkbox" name="email_on_new_order" defaultChecked={notif.email_on_new_order} className="h-6 w-6 accent-[#DAFC69]" />Email me when an order arrives</label>
                <Field label="Email address" hint="Sent through the server mail settings (MAIL_FROM and Brevo or SMTP, see docs/OPERATIONS.md)."><input name="email" type="email" defaultValue={notif.email} className="a-input" /></Field>
                <label className="flex min-h-12 items-center gap-3 text-[16px] text-fg"><input type="checkbox" name="whatsapp_on_new_order" defaultChecked={notif.whatsapp_on_new_order} className="h-6 w-6 accent-[#DAFC69]" />Show a &ldquo;Send to team on WhatsApp&rdquo; button on new orders</label>
                <Field label="Team WhatsApp number"><input name="whatsapp_number" defaultValue={notif.whatsapp_number} inputMode="numeric" className="a-input" /></Field>
                <p className="text-[13px] text-muted">The bell and sound in the admin always work in real time while the admin is open.</p>
                <SubmitButton variant="lime">Save</SubmitButton>
              </ActionForm>,
            )}
          </Card>

          <Card>
            <SectionTitle>Database</SectionTitle>
            <p className="mt-1 text-[16px] text-body">Products in database: {productCount}</p>
            {owner && (
              <ActionForm action={seedStoreAction} className="mt-4">
                <SubmitButton variant="glass">Sync products from config</SubmitButton>
                <p className="mt-2 text-[13px] text-muted">Adds any product from config/products.ts that is missing. Existing products are never overwritten.</p>
              </ActionForm>
            )}
          </Card>
        </div>

        <Card className="lg:col-span-2">
          <SectionTitle>Animations</SectionTitle>
          <p className="mb-4 text-[14px] text-body">How much the storefront moves, for every visitor. Saved changes show on the next page load. Visitors who asked their device for reduced motion never see movement, whatever is chosen here.</p>
          {lock(
            <ActionForm action={saveAnimations} className="space-y-4">
              <input type="hidden" name="version" value={motion.version} />
              <Field label="Animations">
                <select name="level" defaultValue={motion.level} className="a-input">
                  <option value="full">Full: everything</option>
                  <option value="subtle">Subtle: fades only</option>
                  <option value="off">Off: nothing moves</option>
                </select>
              </Field>
              <SubmitButton variant="lime">Save animations</SubmitButton>
            </ActionForm>,
          )}
        </Card>

        <Card className="lg:col-span-2">
          <SectionTitle>Product page: trust line</SectionTitle>
          <p className="mb-4 text-[14px] text-body">The three facts under ADD TO CART on every product page, on one centred line with an acid dot between them. Only write what is true and confirmed.</p>
          {lock(
            <ActionForm action={saveTrustLine} className="space-y-4">
              <input type="hidden" name="version" value={trust.version} />
              <TrustLineEditor initial={trust.items ?? copy().product.trust} max={TRUST_MAX_LEN} />
              {trust.items && <label className="flex min-h-12 items-center gap-3 text-[16px] text-fg"><input type="checkbox" name="reset_trust" className="h-6 w-6 accent-[#DAFC69]" />Go back to the default wording</label>}
              <SubmitButton variant="lime">Save trust line</SubmitButton>
            </ActionForm>,
          )}
        </Card>

        <Card className="lg:col-span-2">
          <SectionTitle>WhatsApp updates to customers</SectionTitle>
          <p className="mb-4 text-[14px] text-body">The message the team opens in WhatsApp from an order (the &ldquo;Send WhatsApp update&rdquo; button, also on each row of the orders list). Nothing is sent automatically: you tap send in WhatsApp. Placeholders: <span className="mono">{PLACEHOLDERS.join("  ")}</span>. Leave a box empty to use the default wording.</p>
          {lock(
            <ActionForm action={saveWhatsappUpdates} className="space-y-4">
              <input type="hidden" name="version" value={updates.version} />
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                {UPDATE_KEYS.map((k) => (
                  <Field key={k} label={UPDATE_LABEL[k]} hint={k === "confirmed" ? "Also used for new and packed orders." : undefined}>
                    <textarea name={k} rows={6} maxLength={UPDATE_MAX_LEN} defaultValue={updates.templates[k]} className="a-input" />
                  </Field>
                ))}
              </div>
              <SubmitButton variant="lime">Save WhatsApp messages</SubmitButton>
            </ActionForm>,
          )}
          <div className="mt-6 flex min-h-12 flex-wrap items-center gap-3 opacity-60" aria-disabled="true" data-testid="email-updates-row">
            <span className="text-[16px] text-fg">Email updates (needs mail setup)</span>
            <span className="status st-new">Not available yet</span>
          </div>
          <p className="text-[13px] text-muted">Not available yet. A later option once email sending is set up.</p>
        </Card>

        <Card className="lg:col-span-2">
          <SectionTitle>Printed documents: logo and tagline</SectionTitle>
          <p className="mb-4 text-[14px] text-body">Shown at the top of the invoice and the packing slip (white paper, so use a dark logo on a transparent or white background). PNG, JPEG or WebP, up to 900 KB, at least 1000 px wide is best.</p>
          {lock(
            <ActionForm action={savePrintBranding} className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <input type="hidden" name="version" value={branding.version} />
              <div>
                <p className="a-label">Preview (on white paper)</p>
                <div className="mt-2 rounded-2xl bg-white p-5 text-black" data-testid="print-logo-preview">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={branding.logo} alt="Printed logo" className="h-[42px] w-auto max-w-full" />
                  <p className="mt-2 text-[12px] uppercase tracking-widest">{branding.tagline}</p>
                </div>
                <p className="mt-2 text-[13px] text-muted">{branding.custom ? "Using your uploaded logo." : "Using the MIEL+ logo."}</p>
              </div>
              <div className="space-y-4">
                <Field label="Upload a new logo"><input name="logo" type="file" accept="image/png,image/jpeg,image/webp" className="a-input" /></Field>
                {branding.custom && <label className="flex min-h-12 items-center gap-3 text-[16px] text-fg"><input type="checkbox" name="reset_logo" className="h-6 w-6 accent-[#DAFC69]" />Go back to the MIEL+ logo</label>}
                <Field label="Tagline under the logo"><input name="tagline" defaultValue={branding.tagline} maxLength={80} className="a-input" /></Field>
                <SubmitButton variant="lime">Save printed branding</SubmitButton>
              </div>
            </ActionForm>,
          )}
        </Card>

        <div id="business" className="scroll-mt-28 lg:col-span-2">
        <Card>
          <SectionTitle>Business details</SectionTitle>
          <p className="mb-4 text-[14px] text-body">These fill the {"{placeholders}"} of the policy pages. Nothing is guessed: leave a box empty if you do not know it yet, and the lines that use it stay hidden on the public page.</p>
          <Link href="/admin/policies" className="pill-btn pill-glass mb-4">Open policy pages</Link>
          {missing.length > 0 && (
            <div className="mb-4 rounded-2xl border border-[#fcd34d]/50 bg-[#fcd34d]/10 p-4" role="alert" data-testid="business-warning">
              <p className="display text-[17px]">Fill in your business details</p>
              <p className="mt-1 text-[15px] text-body">Still empty and used by a published page: {missing.map((m) => m.label).join(", ")}.</p>
            </div>
          )}
          {lock(
            <ActionForm action={saveBusinessDetails} className="space-y-4">
              <input type="hidden" name="version" value={business.version} />
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {BUSINESS_FIELDS.map((f) => (
                  <Field key={f.key} label={f.label} hint={f.hint}>
                    {f.long ? <textarea name={f.key} rows={2} defaultValue={business.values[f.key]} maxLength={300} className="a-input" /> : <input name={f.key} defaultValue={business.values[f.key]} maxLength={200} className="a-input" />}
                  </Field>
                ))}
              </div>
              <p className="text-[13px] text-muted">The delivery fee comes from Settings &gt; Shipping &amp; delivery. Business name, email, phone and WhatsApp use the Store details above when left empty here.</p>
              <SubmitButton variant="lime">Save business details</SubmitButton>
            </ActionForm>,
          )}
        </Card>
        </div>

        <Card className="lg:col-span-2">
          <SectionTitle>Security</SectionTitle>
          {lock(
            <ActionForm action={saveSecurity} className="space-y-4">
              <input type="hidden" name="version" value={versionIn(rows as never, "security")} />
              <label className="flex min-h-12 items-center gap-3 text-[16px] text-fg"><input type="checkbox" name="require_2fa" defaultChecked={security.require_2fa} className="h-6 w-6 accent-[#DAFC69]" />Require two-factor authentication for everyone on the team</label>
              <p className="-mt-2 text-[13px] text-muted">People without it are asked to set it up (authenticator app) the next time they open the admin. Sessions end after 12 hours of inactivity.</p>
              <SubmitButton variant="lime">Save security settings</SubmitButton>
            </ActionForm>,
          )}
        </Card>
      </div>
    </>
  );
}
