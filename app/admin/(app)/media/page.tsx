import { requirePerm } from "@/lib/auth";
import { dataDir } from "@/lib/db";
import { listLibrary } from "@/lib/media-library";
import { MediaLibrary } from "@/components/admin/MediaLibrary";
import { PageHeader } from "@/components/admin/ui";
import { STOREFRONT_TABS, SubNav } from "@/components/admin/SubNav";
import { replaceEverywhereAction } from "./actions";

export const metadata = { title: "Media library" };
export const dynamic = "force-dynamic";

export default async function MediaPage() {
  const admin = await requirePerm("content.manage");
  const items = await listLibrary();
  return (
    <>
      <PageHeader eyebrow="Storefront" title="Media library" />
      <SubNav items={STOREFRONT_TABS} role={admin.role} />
      <p className="mb-5 max-w-3xl text-[16px] text-body">
        Every picture the store uses, where it is used, and one button to replace a picture everywhere it appears. Uploaded files live on the volume
        (<span className="mono !text-[13px]">{dataDir()}/uploads</span>), so they survive every deploy. Built-in photos come with the site.
      </p>
      <MediaLibrary items={items} action={replaceEverywhereAction} />
    </>
  );
}
