import { photoMeta } from "@/config/photos.generated";
import { FallbackImg } from "./FallbackImg";

/** `/uploads/<id>@480-768-1080@1080x1350` (made by lib/storage.ts for images uploaded in the admin). */
function parseUpload(src: string) {
  const m = src.match(/^\/uploads\/([0-9a-f-]{36})@([\d-]+)@(\d+)x(\d+)$/);
  return m ? { id: m[1], widths: m[2].split("-").map(Number), width: Number(m[3]), height: Number(m[4]) } : null;
}

/**
 * Responsive product photo: <picture> with AVIF + WebP at the sizes made by `npm run images`
 * (480/768/1080/1600, never upscaled), explicit width/height, a tiny blurred placeholder,
 * lazy loading unless `priority`. Fill the parent: the parent sets the aspect ratio (4:5).
 * Every picture goes through <FallbackImg>: a dark placeholder while it loads, one retry, then a neutral dark panel with `name` (never the alt text,
 * never a broken-image icon).
 *
 * fit="cover" only where the container is also 4:5. Use fit="contain" in any other ratio so packaging is never cropped.
 */
export function Photo({
  src,
  alt,
  sizes,
  priority = false,
  fit = "cover",
  position = "center",
  name,
  className = "",
}: {
  src: string;
  alt: string;
  sizes: string;
  priority?: boolean;
  fit?: "cover" | "contain";
  position?: string;
  /** Shown on the neutral panel when the picture cannot be loaded (the product name). */
  name?: string;
  className?: string;
}) {
  const m = photoMeta[src];
  const up = !m ? parseUpload(src) : null;
  const common = {
    alt,
    name,
    sizes,
    loading: priority ? ("eager" as const) : ("lazy" as const),
    decoding: priority ? ("sync" as const) : ("async" as const),
    fetchPriority: priority ? ("high" as const) : ("auto" as const),
    className: `absolute inset-0 h-full w-full ${fit === "cover" ? "object-cover" : "object-contain"}`,
    style: { objectPosition: position },
  };
  if (up) {
    // Image uploaded in the admin: AVIF + WebP at several widths on the volume, same <picture> markup as the built-in photos.
    const base = `/uploads/${up.id}`;
    const set = (ext: string) => up.widths.map((w) => `${base}-${w}.${ext} ${w}w`).join(", ");
    const mid = up.widths.includes(1080) ? 1080 : up.widths[up.widths.length - 1];
    return (
      <span className={`relative block overflow-hidden ${className}`}>
        <FallbackImg sources={[{ type: "image/avif", srcSet: set("avif"), sizes }, { type: "image/webp", srcSet: set("webp"), sizes }]} src={`${base}-${mid}.webp`} width={up.width} height={up.height} {...common} />
      </span>
    );
  }
  if (!m) {
    // Any other single-file image (an https URL or a /media file): plain <img>.
    if (!/^(https:\/\/|\/media\/)/.test(src)) return null;
    return (
      <span className={`relative block overflow-hidden ${className}`}>
        <FallbackImg src={src} {...common} decoding="async" />
      </span>
    );
  }
  const set = (ext: string) => m.widths.map((w) => `${src}-${w}.${ext} ${w}w`).join(", ");
  const mid = m.widths.includes(1080) ? 1080 : m.widths[m.widths.length - 1];
  return (
    <span
      className={`relative block overflow-hidden ${className}`}
      style={fit === "cover" ? { backgroundImage: `url(${m.blur})`, backgroundSize: "cover" } : undefined}
    >
      <FallbackImg sources={[{ type: "image/avif", srcSet: set("avif"), sizes }, { type: "image/webp", srcSet: set("webp"), sizes }]} src={`${src}-${mid}.webp`} width={m.width} height={m.height} {...common} />
    </span>
  );
}

/** The raw ingredients of a responsive image (for <picture> art direction such as the hero slideshow), or null for an unknown src. */
export type PhotoSet = { avif: string; webp: string; src: string; width?: number; height?: number };
export function photoSet(src: string): PhotoSet | null {
  const m = photoMeta[src];
  if (m) {
    const set = (ext: string) => m.widths.map((w) => `${src}-${w}.${ext} ${w}w`).join(", ");
    return { avif: set("avif"), webp: set("webp"), src: `${src}-${m.widths.includes(1080) ? 1080 : m.widths[m.widths.length - 1]}.webp`, width: m.width, height: m.height };
  }
  const up = parseUpload(src);
  if (up) {
    const base = `/uploads/${up.id}`;
    const set = (ext: string) => up.widths.map((w) => `${base}-${w}.${ext} ${w}w`).join(", ");
    const mid = up.widths.includes(1080) ? 1080 : up.widths[up.widths.length - 1];
    return { avif: set("avif"), webp: set("webp"), src: `${base}-${mid}.webp`, width: up.width, height: up.height };
  }
  return null;
}

/** Preload the LCP photo (call only for the home hero image). Understands built-in photos and admin uploads. */
export function photoPreload(src: string, sizes: string) {
  const up = !photoMeta[src] ? parseUpload(src) : null;
  if (up) {
    const base = `/uploads/${up.id}`;
    return { href: `${base}-${up.widths.includes(1080) ? 1080 : up.widths[up.widths.length - 1]}.avif`, imageSrcSet: up.widths.map((w) => `${base}-${w}.avif ${w}w`).join(", "), imageSizes: sizes };
  }
  const m = photoMeta[src];
  if (!m) return null;
  return {
    href: `${src}-${m.widths.includes(1080) ? 1080 : m.widths[m.widths.length - 1]}.avif`,
    imageSrcSet: m.widths.map((w) => `${src}-${w}.avif ${w}w`).join(", "),
    imageSizes: sizes,
  };
}
