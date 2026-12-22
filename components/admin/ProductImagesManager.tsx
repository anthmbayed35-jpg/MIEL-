"use client";

import { useMemo, useRef, useState } from "react";
import { saveProductImages } from "@/app/admin/(app)/products/actions";
import { galleryPhotos, isCutout, type PhotoKind, type Product, type ProductPhoto } from "@/config/products";
import { photoMeta } from "@/config/photos.generated";
import { CardMedia } from "../CardMedia";
import { Gallery } from "../product/Gallery";
import { Photo } from "../Photo";
import { ActionForm, SubmitButton } from "./ActionForm";
import { PreviewFrame } from "./PreviewFrame";
import { Card, SectionTitle } from "./ui";

export type InitialImage = { id: string; src: string; alt: string; label: string; kind: string; fx: number; fy: number };
type Meta = { w: number; h: number; transparent: boolean | null };
export type InitialCard = { src: string; fit: "cover" | "contain"; fx: number; fy: number };
type Item = { key: string; id?: string; src: string; alt: string; label: string; kind: string; fx: number; fy: number; meta?: Meta; busy?: number; error?: string };

const MAX = 12;
const ROLES: { kind: string; name: string }[] = [
  { kind: "carton", name: "Carton front (cut-out)" },
  { kind: "carton-angle", name: "Carton, angled (cut-out)" },
  { kind: "sachets", name: "Sachets (cut-out)" },
  { kind: "extra", name: "Gallery scene (4:5)" },
];
const LEGACY = ["pouch-hero", "flat-lay", "sachet-open", "ingredients"];
/** A file input laid invisibly over its button, like the hero editor: the whole button is the tap target (a visually hidden input would be a 1x1 target). */
const OVERLAY = "absolute -inset-px h-[calc(100%+2px)] w-[calc(100%+2px)] cursor-pointer opacity-0";
let seq = 0;
const newKey = () => `n${Date.now().toString(36)}${seq++}`;

/** `/uploads/<id>@480-768@1080x1350` -> the size of the original. */
const sizeOf = (src: string): Meta | undefined => {
  const m = src.match(/@(\d+)x(\d+)$/);
  return m ? { w: Number(m[1]), h: Number(m[2]), transparent: null } : undefined;
};

/** Size, shape and transparency of a picture before it is uploaded. */
async function readMeta(file: File): Promise<Meta | undefined> {
  try {
    const bmp = await createImageBitmap(file);
    const { width: w, height: h } = bmp;
    let transparent: boolean | null = false;
    if (/image\/(png|webp)/.test(file.type)) {
      const c = document.createElement("canvas");
      c.width = Math.min(w, 200);
      c.height = Math.min(h, 200);
      const g = c.getContext("2d");
      if (g) {
        g.drawImage(bmp, 0, 0, c.width, c.height);
        const a = (x: number, y: number) => g.getImageData(x, y, 1, 1).data[3];
        transparent = ![a(0, 0), a(c.width - 1, 0), a(0, c.height - 1), a(c.width - 1, c.height - 1)].every((v) => v > 250);
      } else transparent = null;
    }
    bmp.close();
    return { w, h, transparent };
  } catch {
    return undefined;
  }
}

/** What is wrong with a picture for its role. A warning never blocks the save. */
function warningsFor(kind: string, meta?: Meta): string[] {
  if (!meta) return [];
  const out: string[] = [];
  const ratio = meta.w / meta.h;
  if (kind === "extra" || LEGACY.includes(kind)) {
    if (Math.abs(ratio - 0.8) > 0.06) out.push(`This is ${meta.w}x${meta.h} (${ratio.toFixed(2)}). Gallery scenes are 4:5 (1080x1350); it is cropped to 4:5 around the focal point.`);
    if (meta.w < 1080) out.push(`Only ${meta.w}px wide: smaller than the recommended 1080x1350, it can look soft on high-resolution phones.`);
    if (meta.transparent === true) out.push("This picture has a transparent background, so it looks like a cut-out. Set its role to Carton or Sachets, or it shows on a dark box.");
  } else {
    if (meta.transparent === false) out.push("No transparent background (the corners are solid). A carton or sachets cut-out needs a transparent PNG or WebP, or it is shown as a rectangle.");
    if (meta.h < 1000) out.push(`Only ${meta.h}px tall: a cut-out under 1000px tall looks soft on big screens. Recommended 1400 to 2000px tall.`);
  }
  return out;
}

function upload(file: File, onProgress: (pct: number) => void): Promise<{ src: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/admin/api/product-image");
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => {
      try {
        const j = JSON.parse(xhr.responseText) as { src?: string; error?: string };
        if (xhr.status < 300 && j.src) resolve({ src: j.src });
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

const toPhoto = (i: Item): ProductPhoto => ({ kind: i.kind as PhotoKind, src: i.src, alt: i.alt || "Product photo", label: i.label, focal: { x: i.fx, y: i.fy } });

/** "rgba(r, g, b, a)" as an opaque colour. */
const solid = (rgba: string) => rgba.replace(/rgba\(([^)]+),\s*[\d.]+\)/, "rgb($1)");

export function ProductImagesManager({ productId, name, slug, price, glow, initial, sig, card: savedCard }: { productId: string; name: string; slug: string; price: number; glow: string; initial: InitialImage[]; sig: string; card: InitialCard }) {
  const start = useMemo<Item[]>(() => initial.map((i) => ({ key: i.id, id: i.id, src: i.src, alt: i.alt, label: i.label, kind: i.kind, fx: i.fx, fy: i.fy, meta: sizeOf(i.src) })), [initial]);
  const [items, setItems] = useState<Item[]>(start);
  const [card, setCard] = useState<InitialCard>(savedCard);
  const [cardBusy, setCardBusy] = useState<number | null>(null);
  const [cardError, setCardError] = useState("");
  // after a save the page sends fresh rows and a new signature: the draft starts again from them (the form, and its "saved" message, stay mounted)
  const [syncedSig, setSyncedSig] = useState(sig);
  if (sig !== syncedSig) {
    setSyncedSig(sig);
    setItems(start);
    setCard(savedCard);
  }
  const [note, setNote] = useState("");
  const [focal, setFocal] = useState<string | null>(null);
  const [view, setView] = useState<"phone" | "desktop">("phone");
  const [drag, setDrag] = useState<string | null>(null);
  const [swapTo, setSwapTo] = useState<Record<string, string>>({});
  const drop = useRef<HTMLDivElement>(null);

  const patch = (key: string, p: Partial<Item>) => setItems((l) => l.map((i) => (i.key === key ? { ...i, ...p } : i)));
  const move = (key: string, to: number) =>
    setItems((l) => {
      const from = l.findIndex((i) => i.key === key);
      if (from < 0 || to < 0 || to >= l.length || from === to) return l;
      const c = [...l];
      c.splice(to, 0, c.splice(from, 1)[0]);
      return c;
    });
  const swap = (a: string, b: string) =>
    setItems((l) => {
      const i = l.findIndex((x) => x.key === a);
      const j = l.findIndex((x) => x.key === b);
      if (i < 0 || j < 0 || i === j) return l;
      const c = [...l];
      [c[i], c[j]] = [c[j], c[i]];
      return c;
    });
  const remove = (it: Item) => {
    if (!window.confirm(`Remove this photo from ${name}? It stays until you press Save.`)) return;
    setItems((l) => l.filter((i) => i.key !== it.key));
    if (card.src && card.src === it.src) setCard({ src: "", fit: "cover", fx: 50, fy: 50 });
  };

  async function send(file: File, key: string) {
    patch(key, { busy: 0, error: undefined });
    const meta = await readMeta(file);
    try {
      const r = await upload(file, (pct) => patch(key, { busy: pct }));
      // replacing the photo that is the card image: the card follows the new file
      const old = items.find((i) => i.key === key)?.src;
      if (old) setCard((c) => (c.src === old ? { ...c, src: r.src } : c));
      patch(key, { src: r.src, busy: undefined, meta: meta ?? sizeOf(r.src) });
    } catch (e) {
      patch(key, { busy: undefined, error: e instanceof Error ? e.message : "Upload failed." });
    }
  }

  function addFiles(files: File[]) {
    const images = files.filter((f) => /^image\//.test(f.type) || /\.(jpe?g|png|webp)$/i.test(f.name));
    if (!images.length) return setNote("Choose JPG, PNG or WebP pictures.");
    const room = MAX - items.length;
    if (room <= 0) return setNote(`At most ${MAX} photos per product.`);
    const take = images.slice(0, room);
    setNote(images.length > room ? `Only ${room} more fit (the limit is ${MAX}); the rest were skipped.` : "");
    const added: Item[] = take.map((f) => ({ key: newKey(), src: "", alt: `${name} photo`, label: "PHOTO", kind: "extra", fx: 50, fy: 50, busy: 0 }));
    setItems((l) => [...l, ...added]);
    added.forEach((it, n) => void send(take[n], it.key));
  }

  const replace = (it: Item, file: File | undefined) => {
    if (file) void send(file, it.key);
  };

  const studio = `/images/products/${slug}/${slug}-card`;
  const hasStudio = studio in photoMeta;
  const cardChoices = [
    ...(hasStudio ? [{ src: studio, name: "Studio card (matched set)", fit: "cover" as const }] : []),
    ...items.map((i, n) => ({ src: i.src, name: `Photo ${n + 1}`, fit: isCutout(i.kind as PhotoKind) ? ("contain" as const) : ("cover" as const) })).filter((c) => c.src),
  ];
  if (card.src && !cardChoices.some((c) => c.src === card.src)) cardChoices.push({ src: card.src, name: "Card upload", fit: card.fit });
  const pickCard = (src: string, fit: "cover" | "contain") => setCard({ src, fit, fx: 50, fy: 50 });
  async function uploadCard(file: File) {
    setCardError("");
    setCardBusy(0);
    const meta = await readMeta(file);
    try {
      const r = await upload(file, setCardBusy);
      pickCard(r.src, meta?.transparent ? "contain" : "cover");
    } catch (e) {
      setCardError(e instanceof Error ? e.message : "Upload failed.");
    }
    setCardBusy(null);
  }
  const cardPhoto: ProductPhoto | undefined = card.src ? { kind: "extra", src: card.src, alt: `${name} card image`, label: "CARD", focal: { x: card.fx, y: card.fy } } : undefined;

  const photos = items.filter((i) => i.src).map(toPhoto);
  const gallery = galleryPhotos({ images: photos });
  const previewProduct = { name, glow, images: gallery, card: cardPhoto ? { ...cardPhoto, fit: card.fit } : undefined } as Product;
  const cardPayload = JSON.stringify({ src: card.src, fit: card.fit, focalX: card.fx, focalY: card.fy });
  const cardDirty = JSON.stringify(card) !== JSON.stringify(savedCard);
  const busy = cardBusy !== null || items.some((i) => i.busy !== undefined);
  const bad = items.filter((i) => !i.src || i.alt.trim().length < 3);
  const payload = JSON.stringify(items.filter((i) => i.src).map((i) => ({ id: i.id, src: i.src, alt: i.alt, label: i.label, kind: i.kind, focalX: i.fx, focalY: i.fy })));
  const dirty = cardDirty || payload !== JSON.stringify(start.map((i) => ({ id: i.id, src: i.src, alt: i.alt, label: i.label, kind: i.kind, focalX: i.fx, focalY: i.fy })));

  return (
    <Card>
      <SectionTitle>Photos</SectionTitle>
      <p className="mb-4 text-[14px] text-body">
        The <b>first photo is the primary one</b>: it is on the lineup cards, the menu, the cart, the order page and the share image. The gallery on the product page shows exactly
        these photos in exactly this order, nothing added. Changes stay in this draft until you press <b>Save photos</b>.
      </p>

      <details className="mb-4 rounded-2xl border border-white/10 p-3 text-[14px] text-body">
        <summary className="flex min-h-12 cursor-pointer items-center text-fg">Recommended sizes</summary>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li><b>Carton front, angled carton, sachets:</b> transparent PNG or WebP, 1400 to 2000px tall, any width (about 3:4 to 5:4). A solid background is shown as a rectangle.</li>
          <li><b>Gallery scene:</b> 4:5 portrait, 1080x1350 or larger (under 8 MB; the site makes WebP and AVIF at 480, 768, 1080 and 1600px).</li>
          <li>Use the focal point to choose what a 4:5 crop keeps. Alt text describes what is visible, for example &quot;{name} carton, 12 sachets&quot;.</li>
        </ul>
      </details>

      <div
        ref={drop}
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes("Files")) e.preventDefault();
        }}
        onDrop={(e) => {
          if (!e.dataTransfer.files.length) return;
          e.preventDefault();
          addFiles([...e.dataTransfer.files]);
        }}
        className="mb-4 rounded-2xl border border-dashed border-white/25 p-4"
      >
        <p className="mb-3 text-[15px] text-fg">Drop pictures here, or:</p>
        <div className="flex flex-wrap gap-2">
          <label className="pill-btn pill-lime relative cursor-pointer">
            Choose pictures
            <input type="file" multiple accept="image/jpeg,image/png,image/webp" className={OVERLAY} aria-label="Choose pictures" onChange={(e) => { addFiles([...(e.target.files ?? [])]); e.target.value = ""; }} />
          </label>
          <label className="pill-btn pill-glass relative cursor-pointer sm:hidden">
            Take a photo
            <input type="file" accept="image/*" capture="environment" className={OVERLAY} aria-label="Take a photo" onChange={(e) => { addFiles([...(e.target.files ?? [])]); e.target.value = ""; }} />
          </label>
        </div>
        {note && <p role="status" className="mt-3 text-[14px] text-[#FF8AA0]">{note}</p>}
      </div>

      <ul className="space-y-4" aria-label="Photos in gallery order">
        {items.map((it, n) => {
          const warns = it.src ? warningsFor(it.kind, it.meta) : [];
          const cut = isCutout(it.kind as PhotoKind);
          return (
            <li
              key={it.key}
              data-photo-row={n}
              draggable={!it.busy && it.busy !== 0}
              onDragStart={() => setDrag(it.key)}
              onDragEnd={() => setDrag(null)}
              onDragOver={(e) => drag && e.preventDefault()}
              onDrop={(e) => {
                if (!drag) return;
                e.preventDefault();
                e.stopPropagation();
                move(drag, n);
                setDrag(null);
              }}
              className={`admin-card-flat grid gap-4 p-4 sm:grid-cols-[130px_1fr] ${drag === it.key ? "opacity-50" : ""}`}
            >
              <div>
                <div
                  className={`relative aspect-[4/5] w-[130px] overflow-hidden rounded-xl border border-white/10 ${focal === it.key && !cut ? "cursor-crosshair ring-2 ring-acid" : ""}`}
                  style={{ background: cut ? solid(glow) : "#1c1a17" }}
                  onPointerDown={(e) => {
                    if (focal !== it.key || cut) return;
                    const r = e.currentTarget.getBoundingClientRect();
                    patch(it.key, { fx: Math.round(((e.clientX - r.left) / r.width) * 100), fy: Math.round(((e.clientY - r.top) / r.height) * 100) });
                  }}
                >
                  {it.src ? (
                    cut ? (
                      <span className="packshot absolute inset-[8%] block"><Photo src={it.src} alt="" name={name} sizes="130px" fit="contain" className="h-full w-full" /></span>
                    ) : (
                      <Photo src={it.src} alt="" name={name} sizes="130px" position={`${it.fx}% ${it.fy}%`} className="h-full w-full" />
                    )
                  ) : (
                    <span className="mono absolute inset-0 flex items-center justify-center !text-[13px] !text-body">{it.error ? "FAILED" : `${it.busy ?? 0}%`}</span>
                  )}
                  {it.src && !cut && <span aria-hidden className="pointer-events-none absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-acid bg-black/40" style={{ left: `${it.fx}%`, top: `${it.fy}%` }} />}
                  <span className="mono absolute left-1 top-1 rounded bg-black/60 px-1.5 py-0.5 !text-[13px] !text-fg">{n === 0 ? "PRIMARY" : n + 1}</span>
                </div>
                {it.busy !== undefined && (
                  <div className="mt-2 h-2 w-[130px] overflow-hidden rounded-full bg-white/10" role="progressbar" aria-valuenow={it.busy} aria-valuemin={0} aria-valuemax={100} aria-label="Upload progress">
                    <div className="h-full bg-acid transition-[width]" style={{ width: `${it.busy}%` }} />
                  </div>
                )}
              </div>

              <div className="min-w-0 space-y-3">
                {it.error && <p role="alert" className="rounded-xl border border-[#FF8AA0]/50 bg-[#FF8AA0]/10 p-2 text-[14px] text-[#FF8AA0]">{it.error} Remove this row and try again.</p>}
                <div className="grid grid-cols-1 gap-3 md:grid-cols-[1fr_190px_130px]">
                  <label className="block"><span className="a-label">Alt text (describe the photo)</span><input aria-label={`Alt text, photo ${n + 1}`} value={it.alt} maxLength={140} onChange={(e) => patch(it.key, { alt: e.target.value })} className="a-input" /></label>
                  <label className="block"><span className="a-label">Role</span>
                    <select aria-label={`Role, photo ${n + 1}`} value={it.kind} onChange={(e) => patch(it.key, { kind: e.target.value })} className="a-input">
                      {[...ROLES, ...(LEGACY.includes(it.kind) ? [{ kind: it.kind, name: `${it.kind} (old role)` }] : [])].map((r) => <option key={r.kind} value={r.kind}>{r.name}</option>)}
                    </select>
                  </label>
                  <label className="block"><span className="a-label">Label</span><input aria-label={`Label, photo ${n + 1}`} value={it.label} maxLength={24} onChange={(e) => patch(it.key, { label: e.target.value })} className="a-input" /></label>
                </div>
                {warns.map((w) => <p key={w} className="rounded-xl border border-[#FFC93D]/40 bg-[#FFC93D]/5 p-2 text-[14px] text-[#FFC93D]">{w}</p>)}
                {focal === it.key && !cut && <p className="text-[14px] text-body">Tap the picture to set the focal point: {it.fx}% from the left, {it.fy}% from the top.</p>}

                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" className="pill-btn pill-glass" onClick={() => move(it.key, n - 1)} disabled={n === 0} aria-label={`Up, photo ${n + 1}`}>Up</button>
                  <button type="button" className="pill-btn pill-glass" onClick={() => move(it.key, n + 1)} disabled={n === items.length - 1} aria-label={`Down, photo ${n + 1}`}>Down</button>
                  <button type="button" className="pill-btn pill-glass" onClick={() => move(it.key, 0)} disabled={n === 0 || !it.src} aria-label={`Set as primary, photo ${n + 1}`}>Set as primary</button>
                  <label className="pill-btn pill-glass relative cursor-pointer">
                    Replace
                    <input type="file" accept="image/jpeg,image/png,image/webp" className={OVERLAY} aria-label={`Replace, photo ${n + 1}`} onChange={(e) => { replace(it, e.target.files?.[0]); e.target.value = ""; }} />
                  </label>
                  {!cut && it.src && <button type="button" className={`pill-btn ${focal === it.key ? "pill-lime" : "pill-glass"}`} onClick={() => setFocal(focal === it.key ? null : it.key)} aria-pressed={focal === it.key} aria-label={`Focal point, photo ${n + 1}`}>Focal point</button>}
                  <button type="button" className="pill-btn pill-danger" onClick={() => remove(it)} aria-label={`Remove, photo ${n + 1}`}>Remove</button>
                </div>
                {items.length > 1 && (
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="flex items-center gap-2 text-[14px] text-body">
                      Swap with
                      <select aria-label={`Swap photo ${n + 1} with`} className="a-input !w-auto" value={swapTo[it.key] ?? ""} onChange={(e) => setSwapTo((s) => ({ ...s, [it.key]: e.target.value }))}>
                        <option value="">choose…</option>
                        {items.map((o, m) => (o.key === it.key ? null : <option key={o.key} value={o.key}>photo {m + 1}</option>))}
                      </select>
                    </label>
                    <button type="button" className="pill-btn pill-glass" disabled={!swapTo[it.key]} onClick={() => { swap(it.key, swapTo[it.key]); setSwapTo((s) => ({ ...s, [it.key]: "" })); }} aria-label={`Swap, photo ${n + 1}`}>Swap</button>
                  </div>
                )}
              </div>
            </li>
          );
        })}
        {items.length === 0 && <li className="text-[15px] text-body">No photos yet. Add the first one above; it becomes the primary photo.</li>}
      </ul>

      <section aria-label="Card image" data-card-choice className="mt-6 rounded-2xl border border-white/10 p-4">
        <SectionTitle>Card image</SectionTitle>
        <p className="mb-3 text-[14px] text-body">The picture at the top of the card on the home page lineup and the collection page. It is shown straight, in a 4:5 box. Saved with <b>Save photos</b>.</p>
        <div className="grid gap-4 sm:grid-cols-[180px_1fr]">
          <div
            data-card-focal
            className={`w-[180px] ${card.src && card.fit === "cover" ? "cursor-crosshair" : ""}`}
            onPointerDown={(e) => {
              if (!card.src || card.fit !== "cover") return;
              const r = e.currentTarget.getBoundingClientRect();
              setCard((c) => ({ ...c, fx: Math.min(100, Math.max(0, Math.round(((e.clientX - r.left) / r.width) * 100))), fy: Math.min(100, Math.max(0, Math.round(((e.clientY - r.top) / r.height) * 100))) }));
            }}
          >
            <span className="block overflow-hidden rounded-xl border border-white/10"><CardMedia p={previewProduct} sizes="180px" /></span>
          </div>
          <div className="min-w-0 space-y-3">
            <div className="flex flex-wrap gap-2" role="group" aria-label="Card image choices">
              {[{ src: "", name: "Primary photo", fit: "cover" as const }, ...cardChoices].map((c) => (
                <button key={c.src || "primary"} type="button" className={`pill-btn ${card.src === c.src ? "pill-lime" : "pill-glass"}`} aria-pressed={card.src === c.src} onClick={() => pickCard(c.src, c.fit)}>{c.name}</button>
              ))}
              <label className="pill-btn pill-glass relative cursor-pointer">
                Upload for the card
                <input type="file" accept="image/jpeg,image/png,image/webp" className={OVERLAY} aria-label="Upload a card image" onChange={(e) => { const f = e.target.files?.[0]; if (f) void uploadCard(f); e.target.value = ""; }} />
              </label>
            </div>
            {cardBusy !== null && <p role="status" className="text-[14px] text-body">Uploading… {cardBusy}%</p>}
            {cardError && <p role="alert" className="text-[14px] text-[#FF8AA0]">{cardError}</p>}
            {card.src && card.fit === "cover" && <p className="text-[14px] text-body">Tap the picture to set the focal point: {card.fx}% from the left, {card.fy}% from the top.</p>}
          </div>
        </div>
      </section>

      <ActionForm action={saveProductImages} className="mt-5">
        <input type="hidden" name="product_id" value={productId} />
        <input type="hidden" name="sig" value={sig} />
        <input type="hidden" name="payload" value={payload} />
        <input type="hidden" name="card" value={cardPayload} />
        <div className="flex flex-wrap items-center gap-3">
          <SubmitButton variant="lime">Save photos</SubmitButton>
          <span role="status" className="text-[14px] text-body">
            {busy ? "Uploading…" : bad.length ? `${bad.length} photo${bad.length === 1 ? " needs" : "s need"} alt text (3 characters or more)` : dirty ? "Unsaved changes" : "Everything is saved"}
          </span>
        </div>
      </ActionForm>

      <div className="mt-8">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <SectionTitle>Preview before saving</SectionTitle>
          <div className="flex gap-2" role="group" aria-label="Preview width">
            <button type="button" className={`pill-btn ${view === "phone" ? "pill-lime" : "pill-glass"}`} onClick={() => setView("phone")} aria-pressed={view === "phone"}>Phone 390</button>
            <button type="button" className={`pill-btn ${view === "desktop" ? "pill-lime" : "pill-glass"}`} onClick={() => setView("desktop")} aria-pressed={view === "desktop"}>Desktop 1100</button>
          </div>
        </div>
        {gallery.length === 0 ? (
          <p className="text-[15px] text-body">Add a photo to see the preview.</p>
        ) : (
          <div className="overflow-x-auto" data-preview={view} tabIndex={0} role="region" aria-label="Preview of the product page">
            <PreviewFrame label={`Preview of the ${name} page at ${view === "phone" ? 390 : 1100} pixels`} width={view === "phone" ? 390 : 1100} height={view === "phone" ? 980 : 760} scale={view === "phone" ? 0.85 : 0.65}>
              <div style={{ background: "#23201C", padding: 16, minHeight: "100%" }}>
                <div style={{ display: "flex", flexDirection: view === "phone" ? "column" : "row", gap: 20, alignItems: "flex-start" }}>
                  <div style={{ width: view === "phone" ? "100%" : 560, flex: "none" }}>
                    <Gallery product={previewProduct} preview />
                  </div>
                  <div style={{ width: view === "phone" ? "100%" : 300, flex: "none" }} aria-label="Lineup card">
                    <div className="overflow-hidden rounded-[28px] border border-white/15 bg-[#2a2622]">
                      <CardMedia p={previewProduct} sizes="300px" />
                      <div className="p-4">
                        <p className="display h-product">{name}</p>
                        <p className="display mt-3 text-[30px] leading-none">${price.toFixed(0)} <span className="mono !text-[13px] !text-body">PER BOX</span></p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </PreviewFrame>
          </div>
        )}
        <p className="mt-2 text-[13px] text-muted">The same gallery and card the store draws, from this draft. <a className="underline" href={`/products/${slug}`} target="_blank" rel="noopener noreferrer">Open the live page</a>.</p>
      </div>
    </Card>
  );
}
