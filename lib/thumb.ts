import { photoSet } from "@/components/Photo";

/** The small thumbnail of a product photo (menu, cart, order page): one WebP, 480 px wide, so there is one URL to fetch and to show. null = no file. */
export function thumbUrl(src: string): string | null {
  const s = photoSet(src);
  if (s) return s.src.replace(/-\d+\.webp$/, "-480.webp");
  return /^(https:\/\/|\/media\/)/.test(src) ? src : null;
}
