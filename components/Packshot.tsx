import type { ProductPhoto } from "@/config/products";
import { ProductImage } from "./ProductImage";

/**
 * A cut-out (carton front, angled carton, sachets) drawn the way the site shows packaging: object-fit contain (never cropped), a soft drop shadow
 * and an optional tilt. The parent sets the size of the box; the flavour-colour panel is the parent's background.
 */
export function Packshot({ photo, label, sizes, tilt = 0, priority = false, live = false, className = "" }: { photo?: ProductPhoto; label: string; sizes: string; tilt?: number; priority?: boolean; live?: boolean; className?: string }) {
  return (
    <div className={`packshot ${live ? "tilt-live" : ""} ${className}`} style={{ ["--tilt" as string]: `${tilt}deg` }}>
      <ProductImage photo={photo} alt={label} label={label} sizes={sizes} priority={priority} fit="contain" className="h-full w-full" />
    </div>
  );
}
