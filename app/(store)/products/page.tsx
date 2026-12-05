import { permanentRedirect } from "next/navigation";
import { getCatalog } from "@/lib/catalog";

export const dynamic = "force-dynamic";

/** The old "All products" list now lives on the collection page: old links and bookmarks go, permanently, to THE LINEUP. */
export default async function AllProducts() {
  permanentRedirect((await getCatalog()).lineupHref);
}
