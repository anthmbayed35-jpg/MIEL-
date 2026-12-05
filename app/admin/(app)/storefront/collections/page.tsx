import { requirePerm } from "@/lib/auth";
import { getCatalog } from "@/lib/catalog";
import { currentVersion } from "@/lib/versioned";
import { allCollections } from "@/config/collections";
import { CollectionsEditor } from "@/components/admin/CollectionsEditor";
import { PageHeader } from "@/components/admin/ui";
import { STOREFRONT_TABS, SubNav } from "@/components/admin/SubNav";
import { saveCollections } from "./actions";

export const metadata = { title: "Collections" };

export default async function CollectionsPage() {
  const admin = await requirePerm("content.manage");
  const cat = await getCatalog();
  // the editor always shows every product of the store in each collection (the shown ones first, in their order), so a new product can be placed
  const resolved = allCollections(cat.collections, cat.products);
  const initial = resolved.map((c) => ({ id: c.id, handle: c.handle, title: c.title, line: c.line, seoTitle: c.seoTitle, seoDescription: c.seoDescription, items: c.items.map((i) => ({ productId: i.product.id, visible: i.visible })) }));
  const savedIds = new Set((cat.collections?.[0]?.items ?? []).map((i) => i.productId));
  const newIds = cat.collections ? cat.products.filter((p) => !savedIds.has(p.id)).map((p) => p.id) : [];
  return (
    <>
      <PageHeader eyebrow="Storefront" title="Collections" />
      <SubNav items={STOREFRONT_TABS} role={admin.role} />
      <p className="mb-5 max-w-2xl text-[16px] text-body">THE LINEUP lists the products of the store on one page. Choose which products show and in what order, and edit its title, line and search-engine text. Changes are live at once.</p>
      <CollectionsEditor
        action={saveCollections}
        initial={initial}
        products={cat.products.map((p) => ({ id: p.id, name: p.name }))}
        version={currentVersion("pages_content", "collections")}
        usingDefaults={!cat.collections}
        newIds={newIds}
      />
    </>
  );
}
