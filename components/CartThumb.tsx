import { FallbackImg } from "./FallbackImg";

/** The small carton picture of a cart, checkout or order line: a 4:5 flavour-colour panel with the carton front (contain, never cropped). Lazy; decorative text is carried by the product name next to it. */
export function CartThumb({ src, alt, glow, width = 56, name }: { src?: string | null; alt: string; glow?: string; width?: number; name?: string }) {
  if (!src) return null;
  return (
    <span className="relative block shrink-0 overflow-hidden rounded-xl" style={{ width, aspectRatio: "4 / 5", background: `radial-gradient(90% 75% at 50% 35%, ${glow ?? "rgba(255,255,255,0.12)"}, #1c1a17 92%)` }}>
      <FallbackImg src={src} alt={alt} name={name} width={480} height={600} loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-contain p-1.5" />
    </span>
  );
}
