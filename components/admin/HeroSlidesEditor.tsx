"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ActionForm, SubmitButton, type ActionState } from "./ActionForm";
import { Card, Field } from "./ui";
import {
  blankSlide, HEADLINE_COLORS, LIMITS, MAX_SLIDES, newSlideId, OVERLAYS, POSITIONS, validateRecord,
  type OverlayKey, type Slide, type SlideshowSettings,
} from "@/config/hero-slides";

type LinkOpt = { label: string; href: string };
type Props = {
  action: (prev: ActionState, fd: FormData) => Promise<ActionState>;
  initial: { settings: SlideshowSettings; slides: Slide[] };
  version: number;
  links: LinkOpt[];
  usingDefaults: boolean;
};

/** A plain image URL for the preview (no photo metadata in the browser bundle): uploads and built-in photos at 1080 wide. */
function imgUrl(src: string | null): string | null {
  if (!src) return null;
  const up = src.match(/^\/uploads\/([0-9a-f-]{36})@([\d-]+)@/);
  if (up) {
    const w = up[2].split("-").map(Number);
    return `/uploads/${up[1]}-${w.includes(1080) ? 1080 : w[w.length - 1]}.webp`;
  }
  return src.startsWith("/images/") ? `${src}-1080.webp` : src;
}

/** The slide drawn with the same CSS classes as the storefront (components/hero/SlideView.tsx), inside an iframe of the exact preview width. */
function PreviewSlide({ s }: { s: Slide }) {
  const ov = OVERLAYS[s.overlay];
  const lines = s.headline.split("\n").filter(Boolean);
  const color = s.headlineColor === "acid" ? "#DAFC69" : s.headlineColor === "flavour" ? ov.tint : "#F2EFE8";
  const pos = s.position;
  const side = pos === "left" ? "md:left-[10%] left-[6%]" : pos === "right" ? "md:right-[10%] right-[6%]" : "left-1/2 -translate-x-1/2";
  const textSide = pos === "left" ? "md:right-[5%] md:items-end md:text-right" : "md:left-[5%] md:items-start md:text-left";
  const bg = imgUrl(s.video && s.poster ? s.poster : s.bg ?? s.bgPhone);
  const phone = imgUrl(s.video && s.poster ? null : s.bg ? s.bgPhone : null);
  const ratio = (k: "cutout" | "photo") => (k === "photo" ? 4 / 5 : 4 / 5);
  return (
    <section className="hs" style={{ height: "var(--pv-h)" }}>
      <div className="absolute inset-0 overflow-hidden text-fg" style={{ background: `radial-gradient(120% 90% at 50% 15%, color-mix(in srgb, ${ov.color} 55%, #23201C) 0%, #23201C 78%)` }}>
        {bg && (
          <picture>
            {phone && <source media="(max-width: 767px)" srcSet={phone} />}
            { }
            <img src={bg} alt="" className="absolute inset-0 h-full w-full object-cover" />
          </picture>
        )}
        <div className="absolute inset-0" style={{ background: `color-mix(in srgb, ${ov.color} ${s.opacity}%, transparent)` }} />
        <div className="absolute inset-0 bg-gradient-to-t from-[#14120f]/90 via-[#14120f]/10 to-[#14120f]/45" />
        <div className="absolute inset-x-0 top-[78px] z-10 flex flex-col items-center px-4 text-center md:top-[88px]">
          {s.pill && <p className="mono mb-3 inline-flex min-h-10 items-center rounded-full border border-acid/60 bg-bg/50 px-3 !text-[13px]">{s.pill}</p>}
          <p className="display hs-head" style={{ color }}>
            {lines.map((l, k) => (
              <span key={k} className={`hs-line block hs-l${k}`} style={{ ["--n" as string]: l.length }}>{l}</span>
            ))}
          </p>
        </div>
        {s.product && (
          <div className={`hs-product absolute z-20 ${side}`} style={{ aspectRatio: ratio(s.productKind) }}>
            <div className={`${s.productKind === "photo" ? "tilt" : "hs-cutout"} h-full w-full`} style={{ ["--tilt" as string]: `${s.tilt}deg` }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={imgUrl(s.product)!} alt="" className={`h-full w-full ${s.productKind === "photo" ? "object-cover" : "object-contain"}`} />
            </div>
            {s.second && (
              <div className={`${s.secondKind === "photo" ? "tilt" : "hs-cutout"} absolute -bottom-[3%] -left-[24%] z-[25] w-[46%]`} style={{ ["--tilt" as string]: `${Math.round(s.tilt * -1.5) || 10}deg`, aspectRatio: 4 / 5 }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={imgUrl(s.second)!} alt="" className={`h-full w-full ${s.secondKind === "photo" ? "object-cover" : "object-contain"}`} />
              </div>
            )}
          </div>
        )}
        <div className={`absolute inset-x-5 bottom-[56px] z-30 flex flex-col items-center gap-3 text-center md:inset-x-auto md:bottom-[72px] md:max-w-[380px] ${textSide}`}>
          {s.text && <p className="max-w-[34ch] text-[16px] leading-[1.4] text-[#E7E4DC] md:text-[18px]">{s.text}</p>}
          {s.buttonLabel && <span className="btn">{s.buttonLabel}</span>}
        </div>
      </div>
    </section>
  );
}

/** A real iframe of the chosen width, so the storefront's viewport-based CSS behaves exactly as on that device. Styles are copied from this page. */
function Frame({ width, height, scale, children, label }: { width: number; height: number; scale: number; children: React.ReactNode; label: string }) {
  const ref = useRef<HTMLIFrameElement>(null);
  const [body, setBody] = useState<HTMLElement | null>(null);
  useEffect(() => {
    const d = ref.current?.contentDocument;
    if (!d) return;
    d.open();
    d.write("<!doctype html><html><head><meta name='viewport' content='width=device-width'></head><body></body></html>");
    d.close();
    document.querySelectorAll("link[rel=stylesheet], style").forEach((n) => d.head.appendChild(n.cloneNode(true)));
    d.documentElement.className = document.documentElement.className;
    d.body.className = document.body.className;
    d.body.style.margin = "0";
    d.documentElement.style.setProperty("--pv-h", `${height}px`);
    setBody(d.body);
  }, [height]);
  return (
    <div style={{ width: width * scale, height: height * scale }} className="overflow-hidden rounded-2xl border border-white/10">
      <iframe ref={ref} title={label} style={{ width, height, border: 0, transform: `scale(${scale})`, transformOrigin: "top left" }} />
      {body && createPortal(children, body)}
    </div>
  );
}

type UpKind = "bg" | "phone" | "cutout" | "second" | "poster" | "video";
function FileField({ label, kind, value, accept, onSet, hint, busy, upload }: { label: string; kind: UpKind; value: string | null; accept: string; onSet: (v: string | null) => void; hint?: string; busy: string | null; upload: (k: UpKind, f: File, apply: (s: string) => void) => void }) {
  return (
    <Field label={label}>
      <div className="flex flex-wrap items-center gap-2">
        <label className="pill-btn pill-glass relative min-h-12 cursor-pointer">
          {busy === kind ? "Uploading..." : value ? "Replace" : "Upload"}
          <input type="file" accept={accept} className="absolute -inset-px h-[calc(100%+2px)] w-[calc(100%+2px)] cursor-pointer opacity-0" disabled={busy !== null} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) upload(kind, f, onSet); }} />
        </label>
        {value && <button type="button" className="pill-btn pill-glass" onClick={() => onSet(null)}>Remove</button>}
        <span className="min-w-0 truncate text-[13px] text-body">{value ? value.split("/").pop() : hint ?? "None"}</span>
      </div>
    </Field>
  );
}

export function HeroSlidesEditor({ action, initial, version, links, usingDefaults }: Props) {
  const [settings, setSettings] = useState(initial.settings);
  const [slides, setSlides] = useState(initial.slides);
  const [sel, setSel] = useState(initial.slides[0]?.id ?? "");
  const [busy, setBusy] = useState<string | null>(null);
  const [upErr, setUpErr] = useState("");
  const [drag, setDrag] = useState<number | null>(null);
  const pvRef = useRef<HTMLDivElement>(null);
  const [pvW, setPvW] = useState(700);
  useEffect(() => {
    const el = pvRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setPvW(el.clientWidth));
    setPvW(el.clientWidth);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const cur = slides.find((s) => s.id === sel) ?? slides[0];
  const errors = useMemo(() => validateRecord({ settings, slides }), [settings, slides]);

  const patch = (p: Partial<Slide>) => setSlides((all) => all.map((s) => (s.id === cur?.id ? { ...s, ...p } : s)));
  const move = (from: number, to: number) => {
    if (to < 0 || to >= slides.length || from === to) return;
    setSlides((all) => {
      const c = [...all];
      c.splice(to, 0, c.splice(from, 1)[0]);
      return c;
    });
  };
  const add = () => {
    if (slides.length >= MAX_SLIDES) return;
    const s = blankSlide();
    setSlides([...slides, s]);
    setSel(s.id);
  };
  const dup = (s: Slide) => {
    if (slides.length >= MAX_SLIDES) return;
    const c = { ...s, id: newSlideId(), name: `${s.name} copy`.slice(0, LIMITS.name), enabled: false };
    const i = slides.findIndex((x) => x.id === s.id);
    setSlides([...slides.slice(0, i + 1), c, ...slides.slice(i + 1)]);
    setSel(c.id);
  };
  const remove = (s: Slide) => {
    if (!window.confirm(`Delete the slide "${s.name}"? Save to make it final.`)) return;
    const rest = slides.filter((x) => x.id !== s.id);
    setSlides(rest);
    setSel(rest[0]?.id ?? "");
  };

  async function upload(kind: UpKind, file: File, apply: (src: string) => void) {
    setBusy(kind);
    setUpErr("");
    try {
      const fd = new FormData();
      fd.set("kind", kind);
      fd.set("file", file);
      const r = await fetch("/admin/api/hero-upload", { method: "POST", body: fd });
      const j = (await r.json()) as { src?: string; error?: string };
      if (!r.ok || !j.src) setUpErr(j.error ?? "Upload failed.");
      else apply(j.src);
    } catch {
      setUpErr("Upload failed. Check your connection.");
    }
    setBusy(null);
  }

  const lineCount = (cur?.headline ?? "").split("\n").length;
  const customHref = cur ? !links.some((l) => l.href === cur.buttonHref) : false;

  return (
    <ActionForm action={action} className="space-y-5">
      <input type="hidden" name="version" value={version} />
      <input type="hidden" name="payload" value={JSON.stringify({ settings, slides })} />
      {usingDefaults && <p className="rounded-2xl border border-acid/40 bg-acid/5 p-3 text-[14px]">These are the three default slides. Nothing is saved yet: the home page shows them as they are. Edit, then save to make your version live.</p>}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[340px_1fr]">
        <Card className="min-w-0">
          <div className="mb-3 flex items-center justify-between">
            <p className="display text-[16px]">Slides ({slides.length}/{MAX_SLIDES})</p>
            <button type="button" className="pill-btn pill-lime" onClick={add} disabled={slides.length >= MAX_SLIDES}>Add</button>
          </div>
          <ul className="space-y-2" aria-label="Slides, drag to reorder">
            {slides.map((s, i) => (
              <li
                key={s.id}
                draggable
                onDragStart={() => setDrag(i)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => { if (drag !== null) move(drag, i); setDrag(null); }}
                className={`rounded-2xl border p-3 ${s.id === cur?.id ? "border-acid" : "border-white/10"}`}
              >
                <div className="flex items-center gap-2">
                  <span aria-hidden className="cursor-grab select-none text-body">⋮⋮</span>
                  <button type="button" className="min-h-12 min-w-0 flex-1 truncate text-left text-[16px] text-fg" onClick={() => setSel(s.id)}>{i + 1}. {s.name}</button>
                  <label className="flex min-h-12 items-center gap-2 text-[16px]"><input type="checkbox" checked={s.enabled} onChange={(e) => setSlides((all) => all.map((x) => (x.id === s.id ? { ...x, enabled: e.target.checked } : x)))} className="h-6 w-6 accent-[#DAFC69]" aria-label={`Show ${s.name}`} /> On</label>
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  <button type="button" className="pill-btn pill-glass" aria-label={`Move ${s.name} up`} disabled={i === 0} onClick={() => move(i, i - 1)}>Up</button>
                  <button type="button" className="pill-btn pill-glass" aria-label={`Move ${s.name} down`} disabled={i === slides.length - 1} onClick={() => move(i, i + 1)}>Down</button>
                  <button type="button" className="pill-btn pill-glass" onClick={() => dup(s)} disabled={slides.length >= MAX_SLIDES}>Duplicate</button>
                  <button type="button" className="pill-btn pill-danger" onClick={() => remove(s)}>Delete</button>
                </div>
              </li>
            ))}
          </ul>

          <p className="display mb-2 mt-6 text-[16px]">Slideshow settings</p>
          <div className="space-y-3">
            <label className="flex min-h-12 items-center gap-3 text-[16px] text-fg"><input type="checkbox" checked={settings.autoplay} onChange={(e) => setSettings({ ...settings, autoplay: e.target.checked })} className="h-6 w-6 accent-[#DAFC69]" /> Autoplay</label>
            <Field label={`Seconds per slide: ${settings.seconds}`}><input type="range" min={3} max={12} value={settings.seconds} onChange={(e) => setSettings({ ...settings, seconds: Number(e.target.value) })} className="h-12 w-full accent-[#DAFC69]" /></Field>
            <Field label="Transition"><select value={settings.transition} onChange={(e) => setSettings({ ...settings, transition: e.target.value as "fade" | "slide" })} className="a-input"><option value="fade">Fade</option><option value="slide">Slide</option></select></Field>
            <label className="flex min-h-12 items-center gap-3 text-[16px] text-fg"><input type="checkbox" checked={settings.arrows} onChange={(e) => setSettings({ ...settings, arrows: e.target.checked })} className="h-6 w-6 accent-[#DAFC69]" /> Arrows</label>
            <label className="flex min-h-12 items-center gap-3 text-[16px] text-fg"><input type="checkbox" checked={settings.dots} onChange={(e) => setSettings({ ...settings, dots: e.target.checked })} className="h-6 w-6 accent-[#DAFC69]" /> Dots / progress bar</label>
          </div>
        </Card>

        {cur ? (
          <Card className="min-w-0">
            <p className="display mb-3 text-[16px]">Edit: {cur.name}</p>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Field label="Internal name (admin only)"><input value={cur.name} maxLength={LIMITS.name} onChange={(e) => patch({ name: e.target.value })} className="a-input" /></Field>
              <Field label={`Headline, up to 2 lines (${cur.headline.replace(/\n/g, "").length} characters, line ${Math.min(lineCount, 2)} of 2)`}>
                <textarea
                  rows={2}
                  value={cur.headline}
                  aria-label="Headline"
                  onChange={(e) => patch({ headline: e.target.value.split("\n").slice(0, 2).map((l) => l.slice(0, LIMITS.headlineLine)).join("\n") })}
                  className="a-input"
                />
              </Field>
              <Field label="Headline colour">
                <select value={cur.headlineColor} onChange={(e) => patch({ headlineColor: e.target.value as Slide["headlineColor"] })} className="a-input">
                  {HEADLINE_COLORS.map((c) => <option key={c} value={c}>{c === "off-white" ? "Off-white" : c === "acid" ? "Acid yellow" : "Flavour colour"}</option>)}
                </select>
              </Field>
              <Field label="Overlay colour">
                <select value={cur.overlay} onChange={(e) => patch({ overlay: e.target.value as OverlayKey })} className="a-input">
                  {(Object.keys(OVERLAYS) as OverlayKey[]).map((k) => <option key={k} value={k}>{OVERLAYS[k].label}</option>)}
                </select>
              </Field>
              <Field label={`Overlay strength: ${cur.opacity}%`}><input type="range" min={0} max={100} value={cur.opacity} onChange={(e) => patch({ opacity: Number(e.target.value) })} className="h-12 w-full accent-[#DAFC69]" /></Field>
              <Field label="Product position">
                <select value={cur.position} onChange={(e) => patch({ position: e.target.value as Slide["position"] })} className="a-input">{POSITIONS.map((p) => <option key={p} value={p}>{p}</option>)}</select>
              </Field>
              <Field label={`Tilt: ${cur.tilt} degrees`}><input type="range" min={-15} max={15} value={cur.tilt} onChange={(e) => patch({ tilt: Number(e.target.value) })} className="h-12 w-full accent-[#DAFC69]" /></Field>
              <Field label={`Bottom text (${cur.text.length}/${LIMITS.text})`}><input value={cur.text} maxLength={LIMITS.text} onChange={(e) => patch({ text: e.target.value })} className="a-input" /></Field>
              <Field label={`Button label (${cur.buttonLabel.length}/${LIMITS.button})`}><input value={cur.buttonLabel} maxLength={LIMITS.button} onChange={(e) => patch({ buttonLabel: e.target.value })} className="a-input" /></Field>
              <Field label="Button link">
                <select value={customHref ? "__custom" : cur.buttonHref} onChange={(e) => patch({ buttonHref: e.target.value === "__custom" ? "/" : e.target.value })} className="a-input" aria-label="Button link">
                  {links.map((l) => <option key={l.href} value={l.href}>{l.label}</option>)}
                  <option value="__custom">Custom URL...</option>
                </select>
                {customHref && <input value={cur.buttonHref} maxLength={LIMITS.href} onChange={(e) => patch({ buttonHref: e.target.value })} placeholder="/page or https://..." className="a-input mt-2" aria-label="Custom URL" />}
              </Field>
              <Field label={`Fact pill (optional, ${cur.pill.length}/${LIMITS.pill})`}><input value={cur.pill} maxLength={LIMITS.pill} onChange={(e) => patch({ pill: e.target.value })} className="a-input" /></Field>
              <Field label="Product image alt text"><input value={cur.productAlt} maxLength={140} onChange={(e) => patch({ productAlt: e.target.value })} placeholder="e.g. RED BURN pouch" className="a-input" /></Field>
            </div>

            <div className="mt-5 grid gap-4 md:grid-cols-2">
              <FileField busy={busy} upload={upload} label="Background image (desktop, 1920 px)" kind="bg" value={cur.bg} accept="image/jpeg,image/png,image/webp" onSet={(v) => patch({ bg: v })} />
              <FileField busy={busy} upload={upload} label="Background image for phones (optional, 4:5)" kind="phone" value={cur.bgPhone} accept="image/jpeg,image/png,image/webp" onSet={(v) => patch({ bgPhone: v })} />
              <FileField busy={busy} upload={upload} label="Background video (optional, MP4 or WebM, 12 MB max)" kind="video" value={cur.video} accept="video/mp4,video/webm" onSet={(v) => patch({ video: v })} />
              <FileField busy={busy} upload={upload} label="Video poster (shown before it plays)" kind="poster" value={cur.poster} accept="image/jpeg,image/png,image/webp" onSet={(v) => patch({ poster: v })} />
              <FileField busy={busy} upload={upload} label="Product image (PNG or WebP cut-out)" kind="cutout" value={cur.product} accept="image/png,image/webp,image/jpeg" onSet={(v) => patch({ product: v, productKind: "cutout" })} hint="Upload a transparent cut-out" />
              <FileField busy={busy} upload={upload} label="Second image (optional, a sachet)" kind="second" value={cur.second} accept="image/png,image/webp,image/jpeg" onSet={(v) => patch({ second: v, secondKind: "cutout" })} />
            </div>
            {upErr && <p role="alert" className="mt-3 text-[14px] text-red-300">{upErr}</p>}
          </Card>
        ) : (
          <Card><p className="text-[15px] text-body">No slides. Add one.</p></Card>
        )}
      </div>

      {cur && (
        <Card className="min-w-0">
          <p className="display mb-3 text-[16px]">Live preview</p>
          <div ref={pvRef} className="flex min-w-0 flex-wrap items-start gap-6">
            <div>
              <p className="mono mb-2">Desktop 1440</p>
              <Frame width={1440} height={900} scale={Math.min(0.5, pvW / 1440)} label="Desktop preview"><PreviewSlide s={cur} /></Frame>
            </div>
            <div>
              <p className="mono mb-2">Phone 390</p>
              <Frame width={390} height={658} scale={Math.min(0.6, pvW / 390)} label="Phone preview"><PreviewSlide s={cur} /></Frame>
            </div>
          </div>
        </Card>
      )}

      {errors.length > 0 && (
        <ul className="space-y-1 rounded-2xl border border-red-400/40 bg-red-400/5 p-3 text-[14px] text-red-200" aria-label="Problems to fix">
          {errors.map((e) => <li key={e}>{e}</li>)}
        </ul>
      )}
      <SubmitButton variant="lime">Save slideshow</SubmitButton>
    </ActionForm>
  );
}
