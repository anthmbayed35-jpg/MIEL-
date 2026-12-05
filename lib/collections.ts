import "server-only";
import { allCollections, PRIMARY_ID, type ResolvedCollection } from "@/config/collections";
import { getCatalog, type Catalog } from "./catalog";

/** The primary collection (THE LINEUP) with its products, from an already loaded catalog. */
export function primaryOf(cat: Pick<Catalog, "collections" | "products">): ResolvedCollection {
  const all = allCollections(cat.collections, cat.products);
  return all.find((c) => c.id === PRIMARY_ID) ?? all[0];
}

/** The collection with this URL handle, or undefined. */
export function collectionByHandle(cat: Pick<Catalog, "collections" | "products">, handle: string): ResolvedCollection | undefined {
  return allCollections(cat.collections, cat.products).find((c) => c.handle === handle);
}

/** Where "see all products" goes (for pages that have no catalog at hand, such as the 404 page). */
export async function lineupHref(): Promise<string> {
  return (await getCatalog()).lineupHref;
}
