import { NextResponse } from "next/server";
import { getAdmin } from "@/lib/auth";
import { imageHealth } from "@/lib/image-health";
import { can } from "@/lib/roles";

export const dynamic = "force-dynamic";

/** The image health report for the dashboard card (owner and manager). Fetched by the browser after the dashboard has rendered, so the scan never slows the page. */
export async function GET() {
  const admin = await getAdmin();
  if (!admin) return NextResponse.json({ error: "Sign in again." }, { status: 401 });
  if (!can(admin.role, "products.write")) return NextResponse.json({ error: "Not allowed." }, { status: 403 });
  return NextResponse.json(imageHealth(), { headers: { "Cache-Control": "no-store" } });
}
