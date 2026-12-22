"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ActionForm, SubmitButton, type ActionState } from "./ActionForm";
import { SlideLayout } from "../hero/SlideLayout";
import type { Pic, SlidePics } from "../hero/pics";
import { Card, Field } from "./ui";
import { PreviewFrame as Frame } from "./PreviewFrame";
import {
  blankSlide, HEADLINE_COLORS, LAYOUTS, LIMITS, MAX_SLIDES, newSlideId, OVERLAYS, POSITIONS, validateRecord,
  type OverlayKey, type Slide, type SlideshowSettings,
} from "@/config/hero-slides";

type LinkOpt = { label: string; href: string };
type Props = {
  /** Pictures already on the site (uploads and the built-in product photos) to pick instead of uploading again. */
  library?: { src: string; label: string }[];
  action: (prev: ActionState, fd: FormData) => Promise<ActionState>;
  initial: { settings: SlideshowSettings; slides: Slide[] };
  version: number;
  links: LinkOpt[];
  usingDefaults: boolean;
};

/** Pictures in the browser (no photo metadata in the bundle): uploads use their real widths, built-in photos the three standard widths. */
function clientPic(src: string | null, sizes: string, media?: string): Pic | null {
  if (!src) return null;
  const up = src.match(/^\/uploads\/([0-9a-f-]{36})@([\d-]+)@(\d+)x(\d+)$/);
  if (up) {
    const w = up[2].split("-").map(Number);
    const set = (ext: string) => w.map((x) => `/uploads/${up[1]}-${x}.${ext} ${x}w`).join(", ");
    return { sources: [{ type: "image/avif", srcSet: set("avif"), sizes, media }, { type: "image/webp", srcSet: set("webp"), sizes, media }], src: `/uploads/${up[1]}-${w.includes(1080) ? 1080 : w[w.length - 1]}.webp`, width: Number(up[3]), height: Number(up[4]) };
  }
  if (src.startsWith("/images/")) return { sources: [{ type: "image/webp", srcSet: [480, 768, 1080].map((x) => `${src}-${x}.webp ${x}w`).join(", "), sizes, media }], src: `${src}-1080.webp` };
  return { sources: [], src };
}

function clientPics(s: Slide): SlidePics {
  if (s.layout === "picture") {
    const wide = clientPic(s.bg ?? s.bgPhone, "100vw");
    const tall = clientPic(s.bg ? s.bgPhone : null, "100vw", "(max-width: 767px)");
    // a /media file has no generated source list, so its phone version is named here
    const phone = tall && !tall.sources.length ? [{ srcSet: tall.src, media: "(max-width: 767px)" }] : (tall?.sources ?? []);
    return { bg: wide ? { ...wide, sources: [...phone, ...wide.sources] } : null, product: null, second: null };
  }
  const usePoster = !!(s.video && s.poster);
  const desk = usePoster ? s.poster : s.bg ?? s.bgPhone;
  const phone = !usePoster && s.bg ? s.bgPhone : null;
  const d = clientPic(desk, "100vw");
  const p = clientPic(phone, "100vw", "(max-width: 1023px) and (orientation: portrait)");
  return { bg: d ? { ...d, sources: [...(p?.sources ?? []), ...d.sources] } : null, product: clientPic(s.product, "(max-width: 639px) 80vw, 560px"), second: clientPic(s.second, "40vw") };
}

/** The REAL slide component (components/hero/SlideLayout.tsx) inside the real slideshow markup and CSS, in an iframe of the device width. */
function PreviewSlide({ s }: { s: Slide }) {
  return (
    <section className="hs" data-mode="fade" data-art={s.layout === "picture" ? "" : undefined} style={{ ["--a" as string]: 0 }}>
      <div className="hs-stage">
        <div className="hs-slide" data-active="" data-near="">
          <SlideLayout slide={s} pics={clientPics(s)} index={1} heading="p" eager />
        </div>
      </div>
    </section>
  );
}

/** Click or drag on the picture to choose what a crop keeps; the arrow keys and the sliders do the same. */
function FocalPicker({ src, value, onChange }: { src: string; value: { x: number; y: number }; onChange: (v: { x: number; y: number }) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const set = (e: React.PointerEvent) => {
    const r = box.current?.getBoundingClientRect();
    if (!r) return;
    onChange({ x: Math.round(Math.min(100, Math.max(0, ((e.clientX - r.left) / r.width) * 100))), y: Math.round(Math.min(100, Math.max(0, ((e.clientY - r.top) / r.height) * 100))) });
  };
  const nudge = (e: React.KeyboardEvent) => {
    const d = e.shiftKey ? 10 : 2;
    const k: Record<string, [number, number]> = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d] };
    if (!k[e.key]) return;
    e.preventDefault();
    onChange({ x: Math.min(100, Math.max(0, value.x + k[e.key][0])), y: Math.min(100, Math.max(0, value.y + k[e.key][1])) });
  };
  return (
    <div className="space-y-2">
      <p className="a-label">Focal point of the background (what a crop keeps on phones and desktops): {value.x}% from the left, {value.y}% from the top</p>
      <div
        ref={box}
        role="group"
        aria-label="Focal point picker"
        className="relative w-full max-w-[420px] cursor-crosshair touch-none overflow-hidden rounded-2xl border border-white/15"
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); set(e); }}
        onPointerMove={(e) => { if (e.buttons) set(e); }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt="" className="block h-auto w-full select-none" draggable={false} />
        <button
          type="button"
          aria-label={`Focal point, ${value.x} percent across, ${value.y} percent down. Use the arrow keys.`}
          onKeyDown={nudge}
          className="absolute h-12 w-12 -translate-x-1/2 -translate-y-1/2"
          style={{ left: `${value.x}%`, top: `${value.y}%` }}
        >
          <span className="absolute left-1/2 top-1/2 block h-6 w-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-black bg-acid shadow-[0_0_0_2px_#fff]" />
        </button>
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <label className="block"><span className="a-label">Across: {value.x}%</span><input type="range" min={0} max={100} value={value.x} onChange={(e) => onChange({ ...value, x: Number(e.target.value) })} className="h-12 w-full accent-[#DAFC69]" /></label>
        <label className="block"><span className="a-label">Down: {value.y}%</span><input type="range" min={0} max={100} value={value.y} onChange={(e) => onChange({ ...value, y: Number(e.target.value) })} className="h-12 w-full accent-[#DAFC69]" /></label>
      </div>
    </div>
  );
}

/** What is wrong with a picture before it is uploaded: size, shape and (for cut-outs) transparency. A warning never blocks the upload. */
async function checkImage(kind: "bg" | "phone" | "cutout" | "second" | "poster", file: File): Promise<string[]> {
  const out: string[] = [];
  let bmp: ImageBitmap;
  try {
    bmp = await createImageBitmap(file);
  } catch {
    return out;
  }
  const { width: w, height: h } = bmp;
  const ratio = w / h;
  if (kind === "phone") {
    if (Math.abs(ratio - 0.8) > 0.06) out.push(`This is ${w}x${h} (${ratio.toFixed(2)}). A phone background should be 4:5 (1080x1350); it will be cropped to 4:5 around the focal point.`);
    if (w < 1080 || h < 1350) out.push(`Smaller than the recommended 1080x1350: it can look soft on high-resolution phones.`);
  } else if (kind === "bg" || kind === "poster") {
    if (ratio < 1.3) out.push(`This is ${w}x${h}, a tall picture. A desktop background should be wide (16:9, 1920x1080); on a desktop it will be cropped around the focal point.`);
    if (w < 1600) out.push(`Only ${w}px wide: below 1600px a desktop background looks soft. Recommended 1920x1080.`);
  } else {
    if (!/image\/(png|webp)/.test(file.type)) out.push("Use a PNG or WebP with a transparent background; a JPG cannot be transparent, so the carton would sit in a box.");
    else {
      const c = document.createElement("canvas");
      c.width = Math.min(w, 200);
      c.height = Math.min(h, 200);
      const g = c.getContext("2d");
      if (g) {
        g.drawImage(bmp, 0, 0, c.width, c.height);
        const px = (x: number, y: number) => g.getImageData(x, y, 1, 1).data[3];
        const corners = [px(0, 0), px(c.width - 1, 0), px(0, c.height - 1), px(c.width - 1, c.height - 1)];
        if (corners.every((a) => a > 250)) out.push("This picture has no transparent background (all four corners are solid). Use a cut-out so the carton floats; otherwise it is shown as a rectangle.");
      }
    }
    if (w < 800) out.push(`Only ${w}px wide: a carton under 800px wide looks soft on big phones. Recommended about 1200x1500 (4:5).`);
    if (Math.abs(ratio - 0.8) > 0.25) out.push(`The shape is ${w}x${h}. Carton cut-outs work best at about 4:5.`);
  }
  bmp.close();
  return out;
}

type UpKind = "bg" | "phone" | "cutout" | "second" | "poster" | "video";
function FileField({ label, kind, value, accept, onSet, hint, busy, upload, notes, library }: { library?: { src: string; label: string }[]; notes?: string[]; label: string; kind: UpKind; value: string | null; accept: string; onSet: (v: string | null) => void; hint?: string; busy: string | null; upload: (k: UpKind, f: File, apply: (s: string) => void) => void }) {
  return (
    <Field label={label}>
      <div className="flex flex-wrap items-center gap-2">
        <label className="pill-btn pill-glass relative min-h-12 cursor-pointer">
          {busy === kind ? "Uploading..." : value ? "Replace" : "Upload"}
          <input type="file" accept={accept} className="absolute -inset-px h-[calc(100%+2px)] w-[calc(100%+2px)] cursor-pointer opacity-0" disabled={busy !== null} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) upload(kind, f, onSet); }} />
        </label>
        {value && <button type="button" className="pill-btn pill-glass" onClick={() => onSet(null)}>Remove</button>}
        {library && library.length > 0 && kind !== "video" && (
          <select aria-label={`Choose an existing picture: ${label}`} className="a-input !w-auto max-w-[210px]" value="" onChange={(e) => { if (e.target.value) onSet(e.target.value); }}>
            <option value="">Choose existing…</option>
            {library.map((l) => <option key={l.src} value={l.src}>{l.label}</option>)}
          </select>
        )}
        <span className="min-w-0 truncate text-[13px] text-body">{value ? value.split("/").pop() : hint ?? "None"}</span>
      </div>
      {notes && notes.length > 0 && (
        <ul className="mt-2 space-y-1 rounded-xl border border-amber-300/40 bg-amber-300/5 p-2 text-[14px] text-amber-100" aria-label="Picture warnings">
          {notes.map((n) => <li key={n}>{n}</li>)}
        </ul>
      )}
    </Field>
  );
}

export function HeroSlidesEditor({ action, initial, version, links, usingDefaults, library = [] }: Props) {
  const [settings, setSettings] = useState(initial.settings);
  const [slides, setSlides] = useState(initial.slides);
  const [sel, setSel] = useState(initial.slides[0]?.id ?? "");
  const [busy, setBusy] = useState<string | null>(null);
  const [upErr, setUpErr] = useState("");
  const [notes, setNotes] = useState<Record<string, string[]>>({});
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
    if (kind !== "video") setNotes((n) => ({ ...n, [kind]: [] }));
    try {
      if (kind !== "video") {
        const w = await checkImage(kind, file);
        setNotes((n) => ({ ...n, [kind]: w }));
      }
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
  const art = cur?.layout === "picture"; // one finished picture: the fields that build a slide from parts are not used
  const customHref = cur ? !links.some((l) => l.href === cur.buttonHref) : false;

  return (
    <ActionForm action={action} className="space-y-5">
      <input type="hidden" name="version" value={version} />
      <input type="hidden" name="payload" value={JSON.stringify({ settings, slides })} />
      {usingDefaults && <p className="rounded-2xl border border-acid/40 bg-acid/5 p-3 text-[14px]">Nothing is saved yet: the home page shows the picture slide as it is, and the three product slides are switched off. Edit, then save to make your version live.</p>}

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
              <Field label="Slide type">
                <select value={cur.layout} onChange={(e) => patch({ layout: e.target.value as Slide["layout"] })} className="a-input" aria-label="Slide type">
                  {LAYOUTS.map((l) => <option key={l} value={l}>{l === "picture" ? "Picture (the words are in the image)" : "Built from a background, headline and carton"}</option>)}
                </select>
              </Field>
              {art && <p className="text-[14px] text-body md:col-span-2">The picture is shown whole, never cropped, and the whole of it is clickable. The headline is not drawn on it: it is read by screen readers and search engines. The button sits under the words on the right on desktop and at the bottom on phones, so keep those areas of the picture empty.</p>}
              <Field label={`Headline, up to 2 lines (${cur.headline.replace(/\n/g, "").length} characters, line ${Math.min(lineCount, 2)} of 2)`}>
                <textarea
                  rows={2}
                  value={cur.headline}
                  aria-label="Headline"
                  onChange={(e) => patch({ headline: e.target.value.split("\n").slice(0, 2).map((l) => l.slice(0, LIMITS.headlineLine)).join("\n") })}
                  className="a-input"
                />
              </Field>
              {!art && (<>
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
              <Field label={`Product size: ${cur.scale}%`}><input type="range" min={80} max={120} value={cur.scale} onChange={(e) => patch({ scale: Number(e.target.value) })} className="h-12 w-full accent-[#DAFC69]" /></Field>
              <Field label={`Move left / right: ${cur.offsetX}%`}><input type="range" min={-30} max={30} value={cur.offsetX} onChange={(e) => patch({ offsetX: Number(e.target.value) })} className="h-12 w-full accent-[#DAFC69]" /></Field>
              <Field label={`Move up / down: ${cur.offsetY}%`}><input type="range" min={-30} max={30} value={cur.offsetY} onChange={(e) => patch({ offsetY: Number(e.target.value) })} className="h-12 w-full accent-[#DAFC69]" /></Field>
              <div className="min-w-0">
                <button type="button" className="pill-btn pill-glass" disabled={cur.scale === 100 && cur.offsetX === 0 && cur.offsetY === 0} onClick={() => patch({ scale: 100, offsetX: 0, offsetY: 0 })}>Reset size</button>
              </div>
              <Field label={`Bottom text (${cur.text.length}/${LIMITS.text})`}><input value={cur.text} maxLength={LIMITS.text} onChange={(e) => patch({ text: e.target.value })} className="a-input" /></Field>
              </>)}
              <Field label={`Button label (${cur.buttonLabel.length}/${LIMITS.button})`}><input value={cur.buttonLabel} maxLength={LIMITS.button} onChange={(e) => patch({ buttonLabel: e.target.value })} className="a-input" /></Field>
              <Field label="Button link">
                <select value={customHref ? "__custom" : cur.buttonHref} onChange={(e) => patch({ buttonHref: e.target.value === "__custom" ? "/" : e.target.value })} className="a-input" aria-label="Button link">
                  {links.map((l) => <option key={l.href} value={l.href}>{l.label}</option>)}
                  <option value="__custom">Custom URL...</option>
                </select>
                {customHref && <input value={cur.buttonHref} maxLength={LIMITS.href} onChange={(e) => patch({ buttonHref: e.target.value })} placeholder="/page or https://..." className="a-input mt-2" aria-label="Custom URL" />}
              </Field>
              {!art && <Field label={`Fact pill (optional, ${cur.pill.length}/${LIMITS.pill})`}><input value={cur.pill} maxLength={LIMITS.pill} onChange={(e) => patch({ pill: e.target.value })} className="a-input" /></Field>}
              <Field label={art ? "Picture alt text" : "Product image alt text"}><input value={cur.productAlt} maxLength={140} onChange={(e) => patch({ productAlt: e.target.value })} placeholder={art ? "What the picture shows and says" : "e.g. RED BURN carton"} className="a-input" /></Field>
            </div>

            <div className="mt-5 grid gap-4 md:grid-cols-2">
              <FileField library={library} busy={busy} upload={upload} notes={notes.bg} label={art ? "Picture, desktop (wide, 16:9)" : "Background image, desktop (recommended 1920x1080, wide)"} kind="bg" value={cur.bg} accept="image/jpeg,image/png,image/webp" onSet={(v) => patch({ bg: v })} />
              <FileField library={library} busy={busy} upload={upload} notes={notes.phone} label={art ? "Picture, phones (4:5, recommended 1080x1350 or larger)" : "Background image, phones (optional; 4:5, recommended 1080x1350)"} kind="phone" value={cur.bgPhone} accept="image/jpeg,image/png,image/webp" onSet={(v) => patch({ bgPhone: v })} />
              <div className="min-w-0">
                <button type="button" className="pill-btn pill-glass" disabled={!cur.bg && !cur.bgPhone} onClick={() => patch({ bg: cur.bgPhone, bgPhone: cur.bg })}>Swap backgrounds</button>
              </div>
              {!art && (<>
              <FileField library={library} busy={busy} upload={upload} label="Background video (optional, MP4 or WebM, 12 MB max)" kind="video" value={cur.video} accept="video/mp4,video/webm" onSet={(v) => patch({ video: v })} />
              <FileField library={library} busy={busy} upload={upload} notes={notes.poster} label="Video poster (shown before it plays; 1920x1080)" kind="poster" value={cur.poster} accept="image/jpeg,image/png,image/webp" onSet={(v) => patch({ poster: v })} />
              <FileField library={library} busy={busy} upload={upload} notes={notes.cutout} label="Product image (transparent PNG or WebP cut-out, about 1200x1500)" kind="cutout" value={cur.product} accept="image/png,image/webp,image/jpeg" onSet={(v) => patch({ product: v, productKind: "cutout" })} hint="Upload a transparent cut-out" />
              <FileField library={library} busy={busy} upload={upload} notes={notes.second} label="Second image (optional sachet, transparent PNG or WebP)" kind="second" value={cur.second} accept="image/png,image/webp,image/jpeg" onSet={(v) => patch({ second: v, secondKind: "cutout" })} />
              <div className="min-w-0">
                <button type="button" className="pill-btn pill-glass" disabled={!cur.product && !cur.second} onClick={() => patch({ product: cur.second, second: cur.product, productKind: cur.secondKind, secondKind: cur.productKind })}>Swap with sachets</button>
              </div>
              </>)}
            </div>
            {!art && (cur.bg || cur.bgPhone) && (
              <div className="mt-5">
                <FocalPicker src={clientPic(cur.bg ?? cur.bgPhone, "420px")!.src} value={cur.focal} onChange={(v) => patch({ focal: v })} />
              </div>
            )}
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
              <Frame width={390} height={844} scale={Math.min(0.5, pvW / 390)} label="Phone preview"><PreviewSlide s={cur} /></Frame>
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
