import { archiveProduct } from "@/app/admin/(app)/products/actions";
import { ActionForm, SubmitButton } from "./ActionForm";
import { Card, SectionTitle } from "./ui";

export function ArchiveBox({ productId, archived }: { productId: string; archived: boolean }) {
  return (
    <Card>
      <SectionTitle>{archived ? "Archived" : "Archive"}</SectionTitle>
      <p className="mb-3 text-[14px] text-body">Products are never deleted, so order history stays intact. Archiving just hides it from the store.</p>
      <ActionForm action={archiveProduct}>
        <input type="hidden" name="id" value={productId} />
        {archived && <input type="hidden" name="restore" value="1" />}
        <SubmitButton variant={archived ? "glass" : "danger"} confirm={archived ? undefined : "Archive this product? It will disappear from the store."}>{archived ? "Restore as draft" : "Archive product"}</SubmitButton>
      </ActionForm>
    </Card>
  );
}
