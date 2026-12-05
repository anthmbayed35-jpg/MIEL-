import { forbiddenWord } from "./copy-rules";
import { validHref } from "./hero-slides";

/**
 * The links of the storefront side menu and the footer. Until somebody saves the list (Admin > Marketing > Content > Menu and footer links,
 * record `pages_content` key `nav_links`) the defaults below are used, built at request time from the copy. Each link can be renamed, pointed
 * somewhere else, reordered, hidden, and shown in the menu, the footer (Company column) or both.
 * SHOP and FAQ also appear in the footer's Shop and Help columns; a link added or kept with "footer" on shows in the Company column.
 */
export type NavLink = { id: string; label: string; href: string; enabled: boolean; menu: boolean; footer: boolean };

export const NAV_MAX = 8;
export const NAV_LABEL_MAX = 40;

export const defaultNavLinks = (nav: { shop: string; faq: string }, lineupHref = "/collections/the-lineup"): NavLink[] => [
  { id: "shop", label: nav.shop, href: lineupHref, enabled: true, menu: true, footer: false },
  { id: "faq", label: nav.faq, href: "/#faq", enabled: true, menu: true, footer: false },
  { id: "ambassador", label: "BECOME AN AMBASSADOR", href: "/ambassadors", enabled: true, menu: true, footer: true },
];

const str = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");

/** Cleans untrusted JSON into links (unknown fields dropped, lengths cut, at most NAV_MAX). */
export function sanitizeNavLinks(raw: unknown): NavLink[] {
  const list = Array.isArray(raw) ? (raw as Record<string, unknown>[]) : [];
  const seen = new Set<string>();
  const out: NavLink[] = [];
  for (const x of list.slice(0, NAV_MAX)) {
    let id = /^[\w-]{1,30}$/.test(String(x?.id)) ? String(x.id) : `link-${Math.random().toString(36).slice(2, 7)}`;
    if (seen.has(id)) id = `${id}-${out.length}`;
    seen.add(id);
    out.push({ id, label: str(x?.label, NAV_LABEL_MAX), href: str(x?.href, 200), enabled: x?.enabled !== false, menu: x?.menu !== false, footer: x?.footer === true });
  }
  return out;
}

/** Everything wrong with the list, as sentences. Empty = it can be saved. */
export function validateNavLinks(list: NavLink[], rawCount = list.length): string[] {
  const errs: string[] = [];
  if (rawCount > NAV_MAX) errs.push(`At most ${NAV_MAX} links.`);
  list.forEach((l, i) => {
    const n = `Link ${i + 1}`;
    if (!l.label) errs.push(`${n}: add a label.`);
    if (!validHref(l.href)) errs.push(`${n}: the link must start with / or https://.`);
    const bad = l.label ? forbiddenWord(l.label) : null;
    if (bad) errs.push(`${n}: "${bad}" is not allowed in storefront wording (no medical claims, no offers or scarcity).`);
  });
  return errs;
}

/** What the menu shows, in order. */
export const menuLinks = (list: NavLink[]) => list.filter((l) => l.enabled && l.menu && l.label && l.href);
/** What the footer's Company column shows: the links with "footer" on, except SHOP and FAQ (the footer has its own Shop and Help columns for those). */
export const footerCompanyLinks = (list: NavLink[]) => list.filter((l) => l.enabled && l.footer && l.label && l.href && l.id !== "shop" && l.id !== "faq");
