"use client";

import { useMemo, useState } from "react";
import { ActionForm, SubmitButton, type ActionState } from "./ActionForm";
import { Field } from "./ui";
import { collectionPath, LIMITS, MAX_COLLECTIONS, PRIMARY_ID, validateCollections, type Collection } from "@/config/collections";

type P = { id: string; name: string };

/** THE LINEUP and any other collections: title, URL handle, supporting line, SEO, and the products (shown or hidden, in order). One save, stale-save protected. */
export function CollectionsEditor({ action, initial, products, version, usingDefaults, newIds }: { action: (prev: ActionState, fd: FormData) => Promise<ActionState>; initial: Collection[]; products: P[]; version: number; usingDefaults: boolean; newIds: string[] }) {
  const [cols, setCols] = useState(initial);
  const [sel, setSel] = useState(initial[0]?.id ?? PRIMARY_ID);
  const [drag, setDrag] = useState<number | null>(null);
  const cur = cols.find((c) => c.id === sel) ?? cols[0];
  const errors = useMemo(() => validateCollections(cols), [cols]);
  const name = (id: string) => products.find((p) => p.id === id)?.name ?? "Removed product";
  const patch = (p: Partial<Collection>) => setCols((all) => all.map((c) => (c.id === cur.id ? { ...c, ...p } : c)));
  const move = (from: number, to: number) => {
    if (to < 0 || to >= cur.items.length || from === to) return;
    const items = [...cur.items];
    items.splice(to, 0, items.splice(from, 1)[0]);
    patch({ items });
  };
  const add = () => {
    if (cols.length >= MAX_COLLECTIONS) return;
    const id = `c-${Math.random().toString(36).slice(2, 7)}`;
    setCols([...cols, { id, handle: "", title: "New collection", line: "", seoTitle: "", seoDescription: "", items: products.map((p) => ({ productId: p.id, visible: true })) }]);
    setSel(id);
  };
  const remove = () => {
    if (cur.id === PRIMARY_ID || !window.confirm(`Delete the collection "${cur.title}"? Save to make it final.`)) return;
    const rest = cols.filter((c) => c.id !== cur.id);
    setCols(rest);
    setSel(rest[0].id);
  };
  const shown = cur.items.filter((i) => i.visible).length;
  return (
    <ActionForm action={action} className="space-y-5">
      <input type="hidden" name="version" value={version} />
      <input type="hidden" name="payload" value={JSON.stringify({ collections: cols })} />
      {usingDefaults && <p className="rounded-2xl border border-acid/40 bg-acid/5 p-3 text-[16px]">This is the default Lineup (every product, in the product order). Nothing is saved yet; edit and save to make your version live. Products added later appear at the end until you place them.</p>}

      <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
        <label className="block min-w-0 flex-1">
          <span className="a-label">Collection</span>
          <select value={cur.id} onChange={(e) => setSel(e.target.value)} className="a-input" aria-label="Collection">
            {cols.map((c) => <option key={c.id} value={c.id}>{c.title || "Untitled"} ({collectionPath(c.handle || "...")})</option>)}
          </select>
        </label>
        <div className="flex flex-wrap gap-3">
          <button type="button" className="pill-btn pill-glass" onClick={add} disabled={cols.length >= MAX_COLLECTIONS}>Add a collection</button>
          {cur.id !== PRIMARY_ID && <button type="button" className="pill-btn pill-danger" onClick={remove}>Delete</button>}
          {cur.handle && !usingDefaults && <a href={collectionPath(cur.handle)} target="_blank" rel="noopener noreferrer" className="pill-btn pill-glass">View the page</a>}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Field label={`Title (${cur.title.length}/${LIMITS.title})`}><input value={cur.title} maxLength={LIMITS.title} onChange={(e) => patch({ title: e.target.value })} className="a-input" aria-label="Collection title" /></Field>
        <Field label="URL handle" hint={`The page is at ${collectionPath(cur.handle || "your-handle")}${cur.id === PRIMARY_ID ? ". Every link on the store (menu, See all products, breadcrumbs) follows this handle; the old /shop and /products addresses redirect to it." : ""}`}>
          <input value={cur.handle} maxLength={40} onChange={(e) => patch({ handle: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "") })} className="a-input" aria-label="URL handle" />
        </Field>
        <Field label={`Supporting line (${cur.line.length}/${LIMITS.line})`}><input value={cur.line} maxLength={LIMITS.line} onChange={(e) => patch({ line: e.target.value })} className="a-input" aria-label="Supporting line" /></Field>
        <Field label={`SEO title (${cur.seoTitle.length}/${LIMITS.seoTitle})`}><input value={cur.seoTitle} maxLength={LIMITS.seoTitle} onChange={(e) => patch({ seoTitle: e.target.value })} className="a-input" aria-label="SEO title" /></Field>
        <Field label={`SEO description (${cur.seoDescription.length}/${LIMITS.seoDescription})`} className="md:col-span-2"><textarea rows={2} value={cur.seoDescription} maxLength={LIMITS.seoDescription} onChange={(e) => patch({ seoDescription: e.target.value })} className="a-input" aria-label="SEO description" /></Field>
      </div>

      <div>
        <p className="display mb-2 text-[16px]">Products ({shown} shown of {cur.items.length}). Drag to reorder, or use Up and Down.</p>
        <ul className="space-y-2" aria-label="Products in this collection">
          {cur.items.map((it, i) => (
            <li
              key={it.productId}
              draggable
              onDragStart={() => setDrag(i)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => { if (drag !== null) move(drag, i); setDrag(null); }}
              className={`admin-card-flat flex flex-wrap items-center gap-x-3 gap-y-2 p-3 ${it.visible ? "" : "opacity-70"}`}
            >
              <span aria-hidden className="cursor-grab select-none text-body">⋮⋮</span>
              <span className="min-w-0 flex-1 text-[17px] text-fg">{i + 1}. {name(it.productId)}{newIds.includes(it.productId) && <span className="status st-new ml-2">New</span>}</span>
              <label className="flex min-h-12 items-center gap-2 text-[16px] text-fg"><input type="checkbox" checked={it.visible} onChange={(e) => patch({ items: cur.items.map((x, k) => (k === i ? { ...x, visible: e.target.checked } : x)) })} className="h-6 w-6 accent-[#DAFC69]" aria-label={`Show ${name(it.productId)}`} /> Shown</label>
              <span className="flex gap-2">
                <button type="button" className="pill-btn pill-glass" aria-label={`Move ${name(it.productId)} up`} disabled={i === 0} onClick={() => move(i, i - 1)}>Up</button>
                <button type="button" className="pill-btn pill-glass" aria-label={`Move ${name(it.productId)} down`} disabled={i === cur.items.length - 1} onClick={() => move(i, i + 1)}>Down</button>
              </span>
            </li>
          ))}
        </ul>
      </div>

      {errors.length > 0 && (
        <ul className="space-y-1 rounded-2xl border border-red-400/40 bg-red-400/5 p-3 text-[16px] text-red-200" aria-label="Problems to fix">
          {errors.map((e) => <li key={e}>{e}</li>)}
        </ul>
      )}
      <SubmitButton variant="lime">Save collections</SubmitButton>
    </ActionForm>
  );
}
