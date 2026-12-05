import { packshot, type Product } from "@/config/products";
import { ProductImage } from "./ProductImage";

/** The moments read in the order of a day; the middle one is the centre of the fan (RED BURN). */
const ORDER = ["gold", "red-burn", "creatine"];
const rank = (slug: string) => {
  const i = ORDER.indexOf(slug);
  return i < 0 ? ORDER.length : i;
};

/** [left %, top %, width %, tilt degrees, z-index] for the left, centre and right carton. */
const SLOTS: [number, number, number, number, number][] = [
  [0, 14, 42, -14, 1],
  [27, 0, 46, -6, 3],
  [58, 12, 42, 4, 2],
];

/**
 * The three cartons fanned together, each a carton cut-out tilted with a deep soft shadow, the centre one in front. Real product
 * photos (they are scenes, not transparent cutouts, so they stay rounded cards). The centre image can be the prioritised (LCP) one.
 */
export function Fan({ products, priority = false, className = "" }: { products: Product[]; priority?: boolean; className?: string }) {
  const list = [...products].filter((p) => p.kind !== "bundle" && packshot(p)).sort((a, b) => rank(a.slug) - rank(b.slug)).slice(0, 3);
  if (!list.length) return null;
  // with fewer than three products keep them centred
  const slots = list.length === 3 ? SLOTS : list.length === 2 ? [SLOTS[0], SLOTS[2]] : [SLOTS[1]];
  return (
    <div className={`relative mx-auto aspect-[5/4] w-full ${className}`} role="group" aria-label="The MIEL+ cartons">
      {list.map((p, i) => {
        const [left, top, width, tilt, z] = slots[i];
        const centre = slots[i] === SLOTS[1];
        return (
          <div key={p.slug} className="packshot absolute" style={{ left: `${left}%`, top: `${top}%`, width: `${width}%`, zIndex: z, ["--tilt" as string]: `${tilt}deg` }}>
            <div className="aspect-[4/5] w-full">
              <ProductImage photo={packshot(p)} alt={p.imageAlt} label={p.name} sizes="(min-width: 1024px) 280px, 46vw" priority={priority && centre} fit="contain" className="h-full w-full" />
            </div>
          </div>
        );
      })}
    </div>
  );
}
