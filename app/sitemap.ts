import type { MetadataRoute } from "next";
import { SITE } from "@/config/site";
import { getCatalog } from "@/lib/catalog";
import { allCollections, collectionPath } from "@/config/collections";
import { galleryPhotos, packshot } from "@/config/products";
import { photoSet } from "@/components/Photo";
import { groupScene } from "@/lib/media";
import { listPublishedPolicies, policyHref } from "@/lib/policies";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { products, collections: saved } = await getCatalog();
  const collections = allCollections(saved, products);
  const abs = (src: string) => `${SITE.url}/${(photoSet(src)?.src ?? src).replace(/^\//, "")}`;
  const group = groupScene();
  const groupImages = group.wide ? [`${SITE.url}${group.wide.path}`] : [];
  return [
    { url: SITE.url, lastModified: new Date(), changeFrequency: "weekly", priority: 1, images: groupImages },
    { url: `${SITE.url}/ambassadors`, lastModified: new Date(), changeFrequency: "monthly", priority: 0.4 },
    { url: `${SITE.url}/policies`, lastModified: new Date(), changeFrequency: "monthly", priority: 0.3 },
    ...listPublishedPolicies().map((p) => ({ url: `${SITE.url}${policyHref(p.slug)}`, lastModified: new Date(p.updatedAt), changeFrequency: "monthly" as const, priority: 0.3 })),
    ...collections.map((c) => ({ url: `${SITE.url}${collectionPath(c.handle)}`, lastModified: new Date(), changeFrequency: "weekly" as const, priority: 0.9, images: groupImages })),
    ...products.map((p) => ({
      url: `${SITE.url}/products/${p.slug}`,
      lastModified: new Date(),
      changeFrequency: "weekly" as const,
      priority: 0.8,
      images: [...new Set([packshot(p), ...galleryPhotos(p)].filter((x): x is NonNullable<typeof x> => !!x).map((i) => abs(i.src)))],
    })),
  ];
}
