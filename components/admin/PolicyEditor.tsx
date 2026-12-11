"use client";

import { useMemo, useRef, useState } from "react";
import { PLACEHOLDERS, placeholdersUsed, renderPolicy, type PlaceholderValues } from "@/lib/policy-text";

/**
 * The page editor: a text box with a small toolbar (heading, bold, bullet list, numbered list, link), buttons that insert a {placeholder}, and a live preview
 * that uses the very same renderer as the public page (escaped, only safe tags). The text is saved as typed; HTML tags are removed on save.
 */
export function PolicyEditor({ initialTitle, initialBody, slug, locked, values }: { initialTitle: string; initialBody: string; slug: string; locked: boolean; values: PlaceholderValues }) {
  const [title, setTitle] = useState(initialTitle);
  const [body, setBody] = useState(initialBody);
  const ta = useRef<HTMLTextAreaElement>(null);
  const preview = useMemo(() => renderPolicy(body, { ...values, last_updated: values.last_updated || "today" }), [body, values]);
  const empty = useMemo(() => placeholdersUsed(body).filter((k) => k !== "last_updated" && !String(values[k] ?? "").trim()), [body, values]);

  const edit = (fn: (sel: string, before: string, after: string) => { text: string; from: number; to: number }) => {
    const el = ta.current;
    if (!el) return;
    const { selectionStart: s, selectionEnd: e, value } = el;
    const r = fn(value.slice(s, e), value.slice(0, s), value.slice(e));
    setBody(r.text);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(r.from, r.to);
    });
  };
  const wrap = (open: string, close: string, fallback: string) =>
    edit((sel, a, b) => {
      const mid = sel || fallback;
      return { text: a + open + mid + close + b, from: a.length + open.length, to: a.length + open.length + mid.length };
    });
  const linePrefix = (prefix: string) =>
    edit((sel, a, b) => {
      const start = a.lastIndexOf("\n") + 1;
      const head = a.slice(0, start);
      const lineStart = a.slice(start);
      const chunk = (lineStart + (sel || "Text")).split("\n").map((l) => prefix + l.replace(/^(#{1,3}\s+|[-*]\s+|\d+[.)]\s+)/, "")).join("\n");
      return { text: head + chunk + b, from: head.length + prefix.length, to: head.length + chunk.length }; // the text after the first prefix is selected, so typing replaces it and the prefix stays
    });
  const insert = (text: string) => edit((sel, a, b) => ({ text: a + text + b, from: a.length + text.length, to: a.length + text.length }));
  const btn = "pill-btn pill-glass !min-h-12 !px-4";

  return (
    <div className="space-y-5">
      <label className="block">
        <span className="a-label">Title</span>
        <input name="title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} required className="a-input" />
      </label>
      <label className="block">
        <span className="a-label">Page address {locked && <span className="text-muted">(locked for built-in pages)</span>}</span>
        <input value={slug === "contact" ? "/contact" : `/policies/${slug}`} readOnly className="a-input opacity-70" aria-label="Page address" />
      </label>

      <div>
        <p className="a-label">Page text</p>
        <div className="mt-2 flex flex-wrap gap-2" role="toolbar" aria-label="Formatting">
          <button type="button" className={btn} onClick={() => linePrefix("## ")}>Heading</button>
          <button type="button" className={btn} onClick={() => linePrefix("### ")}>Subheading</button>
          <button type="button" className={btn} onClick={() => wrap("**", "**", "bold text")}><b>Bold</b></button>
          <button type="button" className={btn} onClick={() => linePrefix("- ")}>Bullet list</button>
          <button type="button" className={btn} onClick={() => linePrefix("1. ")}>Numbered list</button>
          <button type="button" className={btn} onClick={() => wrap("[", "](https://)", "link text")}>Link</button>
        </div>
        <textarea
          ref={ta}
          name="body"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={18}
          className="a-input mt-2 min-h-[320px] font-[family-name:var(--font-space-mono)] !text-[16px] leading-relaxed"
          aria-label="Page text"
          spellCheck
        />
        <p className="mt-2 text-[13px] text-muted">Start a line with ## for a heading and - for a bullet. Links look like [text](https://example.com) or [text](/contact). Anything in HTML tags is removed when you save.</p>
      </div>

      <div>
        <p className="a-label">Placeholders (tap one to insert it)</p>
        <div className="mt-2 flex flex-wrap gap-2" data-testid="placeholders">
          {PLACEHOLDERS.map((p) => (
            <button key={p.key} type="button" className="pill-btn pill-glass !min-h-12 !px-3 !text-[13px]" title={p.label} onClick={() => insert(`{${p.key}}`)}>
              {`{${p.key}}`}
            </button>
          ))}
        </div>
        <p className="mt-2 text-[13px] text-muted">A line that uses a placeholder with no value yet is hidden on the public page. Fill the values in Settings &gt; Business details.</p>
        {empty.length > 0 && (
          <p className="mt-2 rounded-2xl border border-[#fcd34d]/50 bg-[#fcd34d]/10 p-3 text-[14px] text-fg" data-testid="editor-empty-warning">
            Not filled in yet: {empty.map((k) => `{${k}}`).join(", ")}. Lines that use them are hidden for now.
          </p>
        )}
      </div>

      <div>
        <p className="a-label">Live preview (how it looks to customers)</p>
        <div className="mt-2 rounded-3xl border border-white/15 bg-[#23201C] p-5 md:p-8" data-testid="editor-preview">
          <p className="display text-[26px]">{title || "Title"}</p>
          <div className="policy-prose mt-4" dangerouslySetInnerHTML={{ __html: preview.html }} />
        </div>
      </div>
    </div>
  );
}
