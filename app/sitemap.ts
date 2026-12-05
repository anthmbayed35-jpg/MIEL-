import type { MetadataRoute } from "next";
import { SITE } from "@/config/site";
import { getCatalog } from "@/lib/catalog";
import { allCollections, collectionPath } from "@/config/collections";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { products, collections: saved } = await getCatalog();
  const collections = allCollections(saved, products);
  return [
    { url: SITE.url, lastModified: new Date(), changeFrequency: "weekly", priority: 1 },
    { url: `${SITE.url}/ambassadors`, lastModified: new Date(), changeFrequency: "monthly", priority: 0.4 },
    ...collections.map((c) => ({ url: `${SITE.url}${collectionPath(c.handle)}`, lastModified: new Date(), changeFrequency: "weekly" as const, priority: 0.9 })),
    ...products.map((p) => ({
      url: `${SITE.url}/products/${p.slug}`,
      lastModified: new Date(),
      changeFrequency: "weekly" as const,
      priority: 0.8,
    })),
  ];
}
