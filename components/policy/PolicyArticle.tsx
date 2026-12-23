import Link from "next/link";
import { renderPolicy } from "@/lib/policy-text";
import { fmtDate, placeholderValues, type PolicyPage } from "@/lib/policies";

/**
 * One policy page: the title, "Last updated <date>", a table of contents on long pages (4 sections or more), the text and a WhatsApp or contact button at the
 * bottom. The text comes from lib/policy-text.ts (escaped, only safe tags), with the {placeholders} filled from the business details; a line whose value is
 * empty is not shown.
 */
export function PolicyArticle({ page, after }: { page: PolicyPage; after?: React.ReactNode }) {
  const values = placeholderValues(page.updatedAt);
  const { html, toc } = renderPolicy(page.body, values);
  const wa = String(values.whatsapp ?? "").replace(/\D/g, "");
  return (
    <article>
      <h1 className="display h-section mt-4">{page.title}</h1>
      <p className="mono mt-3 !text-body" data-testid="last-updated">
        Last updated {fmtDate(page.updatedAt)}
      </p>
      {toc.length >= 4 && (
        <nav aria-label="On this page" className="glass mt-8 phone:mt-6 p-5 phone:p-4" data-testid="toc">
          <p className="mono mb-2">ON THIS PAGE</p>
          <ol className="space-y-2">
            {toc.map((t) => (
              <li key={t.id}>
                <a href={`#${t.id}`} className="link inline-flex min-h-12 items-center text-[17px]">
                  {t.text}
                </a>
              </li>
            ))}
          </ol>
        </nav>
      )}
      <div className="policy-prose mt-8 phone:mt-6" data-testid="policy-body" dangerouslySetInnerHTML={{ __html: html }} />
      {after}
      <div className="mt-12 flex flex-col gap-3 sm:flex-row">
        {wa ? (
          <a href={`https://wa.me/${wa}`} target="_blank" rel="noopener noreferrer" className="btn" data-testid="policy-cta">
            WHATSAPP US
          </a>
        ) : (
          <Link href="/contact" className="btn" data-testid="policy-cta">
            CONTACT US
          </Link>
        )}
        {page.slug !== "contact" && (
          <Link href="/contact" className="btn btn-ghost">
            CONTACT PAGE
          </Link>
        )}
      </div>
    </article>
  );
}
