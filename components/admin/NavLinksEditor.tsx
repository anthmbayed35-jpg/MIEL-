"use client";

import { useMemo, useState } from "react";
import { ActionForm, SubmitButton, type ActionState } from "./ActionForm";
import { NAV_LABEL_MAX, NAV_MAX, validateNavLinks, type NavLink } from "@/config/nav-links";

/** Rename, re-point, reorder, hide or remove the links of the storefront side menu and the footer (Company column). One save, stale-save protected. */
export function NavLinksEditor({ action, initial, version, usingDefaults }: { action: (prev: ActionState, fd: FormData) => Promise<ActionState>; initial: NavLink[]; version: number; usingDefaults: boolean }) {
  const [links, setLinks] = useState(initial);
  const errors = useMemo(() => validateNavLinks(links), [links]);
  const patch = (i: number, p: Partial<NavLink>) => setLinks((all) => all.map((l, k) => (k === i ? { ...l, ...p } : l)));
  const move = (i: number, to: number) => {
    if (to < 0 || to >= links.length) return;
    setLinks((all) => {
      const c = [...all];
      c.splice(to, 0, c.splice(i, 1)[0]);
      return c;
    });
  };
  const check = "flex min-h-12 items-center gap-2 text-[16px] text-fg";
  return (
    <ActionForm action={action} className="space-y-4">
      <input type="hidden" name="version" value={version} />
      <input type="hidden" name="payload" value={JSON.stringify(links)} />
      {usingDefaults && <p className="rounded-2xl border border-acid/40 bg-acid/5 p-3 text-[16px]">These are the default links. Nothing is saved yet; edit and save to make your version live.</p>}
      <ul className="space-y-3" aria-label="Menu and footer links">
        {links.map((l, i) => (
          <li key={l.id} className="admin-card-flat space-y-3 p-4">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <label className="block"><span className="a-label">Label ({l.label.length}/{NAV_LABEL_MAX})</span><input value={l.label} maxLength={NAV_LABEL_MAX} onChange={(e) => patch(i, { label: e.target.value })} className="a-input" aria-label={`Label of link ${i + 1}`} /></label>
              <label className="block"><span className="a-label">Link</span><input value={l.href} maxLength={200} onChange={(e) => patch(i, { href: e.target.value })} className="a-input" placeholder="/ambassadors or https://..." aria-label={`Address of link ${i + 1}`} /></label>
            </div>
            <div className="flex flex-wrap items-center gap-x-5">
              <label className={check}><input type="checkbox" checked={l.enabled} onChange={(e) => patch(i, { enabled: e.target.checked })} className="h-6 w-6 accent-[#DAFC69]" /> Shown</label>
              <label className={check}><input type="checkbox" checked={l.menu} onChange={(e) => patch(i, { menu: e.target.checked })} className="h-6 w-6 accent-[#DAFC69]" /> In the menu</label>
              <label className={check}><input type="checkbox" checked={l.footer} onChange={(e) => patch(i, { footer: e.target.checked })} className="h-6 w-6 accent-[#DAFC69]" /> In the footer (Company)</label>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="pill-btn pill-glass" aria-label={`Move ${l.label || "link"} up`} disabled={i === 0} onClick={() => move(i, i - 1)}>Up</button>
              <button type="button" className="pill-btn pill-glass" aria-label={`Move ${l.label || "link"} down`} disabled={i === links.length - 1} onClick={() => move(i, i + 1)}>Down</button>
              <button type="button" className="pill-btn pill-danger" onClick={() => setLinks((all) => all.filter((_, k) => k !== i))}>Remove</button>
            </div>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="pill-btn pill-glass" disabled={links.length >= NAV_MAX} onClick={() => setLinks((all) => [...all, { id: `link-${Math.random().toString(36).slice(2, 7)}`, label: "", href: "/", enabled: true, menu: true, footer: false }])}>Add a link</button>
      </div>
      {errors.length > 0 && (
        <ul className="space-y-1 rounded-2xl border border-red-400/40 bg-red-400/5 p-3 text-[16px] text-red-200" aria-label="Problems to fix">
          {errors.map((e) => <li key={e}>{e}</li>)}
        </ul>
      )}
      <SubmitButton variant="lime">Save links</SubmitButton>
    </ActionForm>
  );
}
