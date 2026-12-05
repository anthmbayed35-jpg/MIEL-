import { permanentRedirect } from "next/navigation";
import { getCatalog } from "@/lib/catalog";

export const dynamic = "force-dynamic";

/** /collections has no page of its own: it goes to the primary collection, THE LINEUP. */
export default async function CollectionsIndex() {
  permanentRedirect((await getCatalog()).lineupHref);
}
