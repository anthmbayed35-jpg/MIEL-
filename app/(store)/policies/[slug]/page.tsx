import { notFound, permanentRedirect } from "next/navigation";
import { PolicyArticle } from "@/components/policy/PolicyArticle";
import { PolicyShell } from "@/components/policy/PolicyShell";
import { getPolicyBySlug, placeholderValues } from "@/lib/policies";
import { plainSummary } from "@/lib/policy-text";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const p = getPolicyBySlug(slug);
  if (!p?.published) return { title: "Policy" };
  return { title: p.title, description: plainSummary(p.body, placeholderValues(p.updatedAt)), alternates: { canonical: `/policies/${p.slug}` } };
}

/** A policy page (built-in or custom) from Admin > Policies. An unpublished or unknown page is a 404. Open in maintenance mode. */
export default async function PolicyPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (slug === "contact") permanentRedirect("/contact");
  const page = getPolicyBySlug(slug);
  if (!page || !page.published) notFound();
  return (
    <PolicyShell>
      <PolicyArticle page={page} />
    </PolicyShell>
  );
}
