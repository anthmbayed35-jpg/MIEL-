import { photoMeta } from "@/config/photos.generated";

/** `/uploads/<id>@480-768-1080@1080x1350` (made by lib/storage.ts for images uploaded in the admin). */
function parseUpload(src: string) {
  const m = src.match(/^\/uploads\/([0-9a-f-]{36})@([\d-]+)@(\d+)x(\d+)$/);
  return m ? { id: m[1], widths: m[2].split("-").map(Number), width: Number(m[3]), height: Number(m[4]) } : null;
}

/**
 * Responsive product photo: <picture> with AVIF + WebP at the sizes made by `npm run images`
 * (480/768/1080/1600, never upscaled), explicit width/height, a tiny blurred placeholder,
 * lazy loading unless `priority`. Fill the parent: the parent sets the aspect ratio (4:5).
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
  className = "",
}: {
  src: string;
  alt: string;
  sizes: string;
  priority?: boolean;
  fit?: "cover" | "contain";
  position?: string;
  className?: string;
}) {
  const m = photoMeta[src];
  const up = !m ? parseUpload(src) : null;
  if (up) {
    // Image uploaded in the admin: AVIF + WebP at several widths on the volume, same <picture> markup as the built-in photos.
    const base = `/uploads/${up.id}`;
    const set = (ext: string) => up.widths.map((w) => `${base}-${w}.${ext} ${w}w`).join(", ");
    const mid = up.widths.includes(1080) ? 1080 : up.widths[up.widths.length - 1];
    return (
      <span className={`relative block overflow-hidden ${className}`}>
        <picture>
          <source type="image/avif" srcSet={set("avif")} sizes={sizes} />
          <source type="image/webp" srcSet={set("webp")} sizes={sizes} />
          <img
            src={`${base}-${mid}.webp`}
            alt={alt}
            width={up.width}
            height={up.height}
            sizes={sizes}
            loading={priority ? "eager" : "lazy"}
            decoding="async"
            fetchPriority={priority ? "high" : "auto"}
            className={`absolute inset-0 h-full w-full ${fit === "cover" ? "object-cover" : "object-contain"}`}
            style={{ objectPosition: position }}
          />
        </picture>
      </span>
    );
  }
  if (!m) {
    // Any other single-file image (an https URL): plain <img>.
    if (!/^(https:\/\/|\/media\/)/.test(src)) return null;
    return (
      <span className={`relative block overflow-hidden ${className}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt={alt}
          sizes={sizes}
          loading={priority ? "eager" : "lazy"}
          decoding="async"
          fetchPriority={priority ? "high" : "auto"}
          className={`absolute inset-0 h-full w-full ${fit === "cover" ? "object-cover" : "object-contain"}`}
          style={{ objectPosition: position }}
        />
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
      <picture>
        <source type="image/avif" srcSet={set("avif")} sizes={sizes} />
        <source type="image/webp" srcSet={set("webp")} sizes={sizes} />
        <img
          src={`${src}-${mid}.webp`}
          alt={alt}
          width={m.width}
          height={m.height}
          sizes={sizes}
          loading={priority ? "eager" : "lazy"}
          decoding={priority ? "sync" : "async"}
          fetchPriority={priority ? "high" : "auto"}
          className={`absolute inset-0 h-full w-full ${fit === "cover" ? "object-cover" : "object-contain"}`}
          style={{ objectPosition: position }}
        />
      </picture>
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
