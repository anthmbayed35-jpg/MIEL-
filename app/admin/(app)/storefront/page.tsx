import { redirect } from "next/navigation";
import { requirePerm } from "@/lib/auth";

export default async function StorefrontIndex() {
  await requirePerm("content.manage");
  redirect("/admin/storefront/hero");
}
