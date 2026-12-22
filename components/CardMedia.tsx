import { isCutout, packshot, type Product } from "@/config/products";
import { Photo } from "./Photo";

/** "rgba(r, g, b, a)" as an opaque colour. */
const solid = (rgba: string) => rgba.replace(/rgba\(([^)]+),\s*[\d.]+\)/, "rgb($1)");

/**
 * The picture at the top of a product card: ONE straight, full-bleed 4:5 image (never rotated), then a thin line in the flavour colour.
 * It is the product's card image (chosen in the admin), else its primary photo. "cover" fills the box around the focal point; a transparent
 * cut-out ("contain") stands upright on the dark studio backdrop with a soft shadow, never cropped. Hover zooms very slightly (globals.css).
 */
export function CardMedia({ p, sizes, priority = false }: { p: Product; sizes: string; priority?: boolean }) {
  const primary = packshot(p);
  const photo = p.card ?? primary;
  const contain = p.card ? p.card.fit === "contain" : !!primary && isCutout(primary.kind);
  return (
    <span data-card-media={photo ? (contain ? "cutout" : "cover") : "empty"} className="block" style={{ ["--tint" as string]: solid(p.glow) }}>
      <span className={`relative block aspect-[4/5] overflow-hidden bg-[#151312] ${contain ? "card-studio" : ""}`}>
        {photo ? (
          <span className={`card-zoom absolute block ${contain ? "card-cutout" : "inset-0"}`}>
            <Photo src={photo.src} alt={photo.alt} name={p.name} sizes={sizes} priority={priority} fit={contain ? "contain" : "cover"} position={contain ? "center bottom" : `${photo.focal?.x ?? 50}% ${photo.focal?.y ?? 50}%`} className="h-full w-full" />
          </span>
        ) : (
          <span role="img" aria-label={`${p.name} (image placeholder)`} className="absolute inset-0 flex items-center justify-center">
            <span className="mono !text-body opacity-70">{p.name}</span>
          </span>
        )}
      </span>
      <span aria-hidden data-card-accent className="block h-[3px]" style={{ background: "var(--tint)" }} />
    </span>
  );
}
