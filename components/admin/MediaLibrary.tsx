"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import type { LibraryItem } from "@/lib/media-library";
import { Photo } from "../Photo";
import type { ActionState } from "./ActionForm";
import { Flash } from "./ui";

type Filter = "all" | "used" | "unused" | "broken";

function upload(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/admin/api/product-image");
    xhr.onload = () => {
      try {
        const j = JSON.parse(xhr.responseText) as { src?: string; error?: string };
        if (xhr.status < 300 && j.src) resolve(j.src);
        else reject(new Error(j.error ?? "Upload failed."));
      } catch {
        reject(new Error("Upload failed."));
      }
    };
    xhr.onerror = () => reject(new Error("Upload failed. Check your connection."));
    const fd = new FormData();
    fd.set("file", file);
    xhr.send(fd);
  });
}

/** The Media Library: filter, see where each picture is used, copy its address, and replace it everywhere (upload, then one confirmed action). */
export function MediaLibrary({ items, action }: { items: LibraryItem[]; action: (prev: ActionState, fd: FormData) => Promise<ActionState> }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [msg, setMsg] = useState<{ ok?: string; error?: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [, start] = useTransition();
  const shown = items.filter((i) => (filter === "all" ? true : filter === "used" ? i.usages.length > 0 : filter === "unused" ? i.usages.length === 0 : !!i.broken));
  const count = (f: Filter) => items.filter((i) => (f === "all" ? true : f === "used" ? i.usages.length > 0 : f === "unused" ? i.usages.length === 0 : !!i.broken)).length;

  async function replace(it: LibraryItem, file: File | undefined) {
    if (!file) return;
    if (!it.usages.length) return setMsg({ error: "Nothing uses that picture, so there is nothing to replace." });
    if (!window.confirm(`Replace "${it.title}" with the new picture in ${it.usages.length} place${it.usages.length === 1 ? "" : "s"}?`)) return;
    setBusy(it.src);
    setMsg(null);
    try {
      const src = await upload(file);
      const fd = new FormData();
      fd.set("old", it.src);
      fd.set("new", src);
      start(async () => {
        const r = await action(null, fd);
        setMsg(r ?? { error: "Nothing happened." });
        setBusy(null);
      });
    } catch (e) {
      setMsg({ error: e instanceof Error ? e.message : "Upload failed." });
      setBusy(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter pictures">
        {(["all", "used", "unused", "broken"] as Filter[]).map((f) => (
          <button key={f} type="button" className={`pill-btn ${filter === f ? "pill-lime" : "pill-glass"}`} aria-pressed={filter === f} onClick={() => setFilter(f)}>
            {f === "all" ? "All" : f === "used" ? "In use" : f === "unused" ? "Unused" : "Broken"} ({count(f)})
          </button>
        ))}
      </div>
      <div role="status">{msg && <Flash msg={msg.ok} error={msg.error} />}</div>
      <ul className="grid grid-cols-1 gap-4 md:grid-cols-2" aria-label="Pictures">
        {shown.map((it) => (
          <li key={it.src} data-media-item={it.src} className="admin-card-flat grid grid-cols-[96px_1fr] gap-4 p-4">
            <div className="relative aspect-[4/5] w-24 overflow-hidden rounded-xl border border-white/10 bg-[#1c1a17]">
              {!it.broken && <Photo src={it.src} alt="" name={it.title} sizes="96px" fit="contain" className="h-full w-full" />}
              {it.broken && <span className="mono absolute inset-0 flex items-center justify-center !text-[13px] !text-[#FF8AA0]">MISSING</span>}
            </div>
            <div className="min-w-0 space-y-2">
              <p className="display text-[16px] leading-tight">{it.title}</p>
              <p className="mono break-all !text-[16px] !leading-[1.4] !normal-case !text-body">{it.src}</p>
              <p className="flex flex-wrap gap-2 text-[13px]">
                <span className="status st-new">{it.builtin ? "BUILT-IN" : "UPLOADED"}</span>
                {it.width > 0 && <span className="text-body">{it.width}x{it.height}</span>}
                {it.bytes > 0 && <span className="text-body">{Math.round(it.bytes / 1000)} KB</span>}
                {!it.usages.length && !it.broken && <span className="status st-draft">UNUSED</span>}
                {it.broken && <span className="status st-refused">BROKEN</span>}
              </p>
              {it.broken && <p className="text-[14px] text-[#FF8AA0]">{it.broken}</p>}
              {it.usages.length > 0 && (
                <ul className="space-y-1 text-[14px]" aria-label="Where it is used">
                  {it.usages.map((u, n) => (
                    <li key={n}><Link href={u.href} className="inline-flex min-h-12 items-center text-fg underline-offset-4 hover:underline">{u.area}: {u.label}</Link></li>
                  ))}
                </ul>
              )}
              <label className={`pill-btn pill-glass relative inline-flex cursor-pointer ${!it.usages.length || busy ? "opacity-50" : ""}`}>
                {busy === it.src ? "Replacing…" : "Replace everywhere"}
                <input type="file" accept="image/jpeg,image/png,image/webp" className="absolute -inset-px h-[calc(100%+2px)] w-[calc(100%+2px)] cursor-pointer opacity-0" disabled={!it.usages.length || !!busy} aria-label={`Replace everywhere: ${it.title}`} onChange={(e) => { void replace(it, e.target.files?.[0]); e.target.value = ""; }} />
              </label>
            </div>
          </li>
        ))}
        {shown.length === 0 && <li className="text-[15px] text-body">Nothing here.</li>}
      </ul>
    </div>
  );
}
