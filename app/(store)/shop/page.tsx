import { permanentRedirect } from "next/navigation";
import { getCatalog } from "@/lib/catalog";

export const dynamic = "force-dynamic";

/** The old /shop address (links, bookmarks) goes, permanently, to THE LINEUP. */
export default async function OldShop() {
  permanentRedirect((await getCatalog()).lineupHref);
}
