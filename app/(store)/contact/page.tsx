import { notFound } from "next/navigation";
import { ContactForm } from "@/components/policy/ContactForm";
import { PolicyArticle } from "@/components/policy/PolicyArticle";
import { PolicyShell } from "@/components/policy/PolicyShell";
import { getPolicyBySlug, placeholderValues } from "@/lib/policies";
import { plainSummary } from "@/lib/policy-text";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const p = getPolicyBySlug("contact");
  if (!p?.published) return { title: "Contact" };
  return { title: p.title, description: plainSummary(p.body, placeholderValues(p.updatedAt)), alternates: { canonical: "/contact" } };
}

/** /contact: the editable text (Admin > Policies > Contact), then the message form. Open in maintenance mode. */
export default async function ContactPage() {
  const page = getPolicyBySlug("contact");
  if (!page || !page.published) notFound();
  return (
    <PolicyShell back={null}>
      <PolicyArticle page={page} after={<ContactForm />} />
    </PolicyShell>
  );
}
