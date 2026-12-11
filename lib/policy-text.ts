/**
 * Policy page text: a small Markdown-style format (## heading, ### subheading, **bold**, - bullet, 1. numbered, [text](link)) with {placeholders}.
 * Pure functions (no server code), so the admin editor's live preview and the public page use the SAME renderer.
 *
 * Safety: every piece of text is HTML-escaped before it is placed in the output, HTML tags typed in the source are removed first (script and style with their
 * content), and a link is kept only when it points to http(s), mailto, tel or a path on this site. The output holds only the tags built here
 * (h2 h3 p ul ol li strong a br), so it cannot carry a script, an event handler or a style.
 */
export const PLACEHOLDERS = [
  { key: "business_name", label: "Business name" },
  { key: "business_address", label: "Business address" },
  { key: "contact_email", label: "Contact email" },
  { key: "contact_phone", label: "Contact phone" },
  { key: "whatsapp", label: "WhatsApp number" },
  { key: "business_hours", label: "Opening hours" },
  { key: "delivery_fee", label: "Delivery fee (from Shipping settings)" },
  { key: "delivery_time", label: "Estimated delivery time" },
  { key: "delivery_areas", label: "Delivery areas" },
  { key: "delivery_attempts", label: "Delivery attempts" },
  { key: "lbp_rate", label: "LBP rate for cash payments" },
  { key: "return_window", label: "Return window" },
  { key: "refund_method", label: "Refund method" },
  { key: "last_updated", label: "Last updated date" },
] as const;
export type PlaceholderKey = (typeof PLACEHOLDERS)[number]["key"];
export type PlaceholderValues = Partial<Record<PlaceholderKey, string>>;

/** Remove anything that looks like an HTML tag (script and style blocks with their content, comments, then every remaining tag). */
export function stripHtml(src: string): string {
  let s = String(src ?? "").replace(/\r\n?/g, "\n");
  s = s.replace(/<!--[\s\S]*?-->/g, "");
  s = s.replace(/<\s*(script|style|iframe|object|embed)\b[\s\S]*?<\s*\/\s*\1\s*>/gi, "");
  s = s.replace(/<\s*(script|style|iframe|object|embed)\b[^>]*>?/gi, ""); // an unclosed one
  // repeat: removing a tag can join the pieces around it into a new one ("<scr<b>ipt>")
  let prev: string;
  do {
    prev = s;
    s = s.replace(/<\/?[a-zA-Z!?][^<>]*>/g, "");
  } while (s !== prev);
  return s.replace(/<(?=[a-zA-Z/!?])/g, "&lt;"); // a stray "<" that starts something tag-like
}

const esc = (s: string) => s.replace(/&(?!(?:amp|lt|gt|quot|#39);)/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const SAFE_HREF = /^(https?:\/\/[^\s"'<>]+|mailto:[^\s"'<>]+|tel:[+0-9 ()-]+|\/[^\s"'<>]*)$/i;
const slugify = (s: string) => s.toLowerCase().replace(/&[a-z#0-9]+;/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "section";

/** **bold** and [text](link) inside one line, escaped. */
function inline(raw: string): string {
  let out = "";
  let i = 0;
  const re = /\[([^\]\n]{1,200})\]\(([^)\s]{1,500})\)|\*\*([^*\n]{1,300})\*\*/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw))) {
    out += esc(raw.slice(i, m.index));
    if (m[1] !== undefined) {
      const href = m[2];
      out += SAFE_HREF.test(href) ? `<a href="${esc(href)}"${/^https?:/i.test(href) ? ' target="_blank" rel="noopener noreferrer"' : ""}>${esc(m[1])}</a>` : esc(m[1]);
    } else out += `<strong>${esc(m[3])}</strong>`;
    i = m.index + m[0].length;
  }
  return out + esc(raw.slice(i));
}

/**
 * Fill {placeholders} line by line. A line that uses a placeholder with no value is dropped (so nothing like "Our address is ." or "{braces}" is ever shown);
 * an unknown {word} counts as empty.
 */
export function fillPlaceholders(src: string, values: PlaceholderValues): string {
  const known = new Set<string>(PLACEHOLDERS.map((p) => p.key));
  return src
    .split("\n")
    .filter((line) => {
      for (const m of line.matchAll(/\{([a-z_]+)\}/g)) if (!known.has(m[1]) || !String(values[m[1] as PlaceholderKey] ?? "").trim()) return false;
      return true;
    })
    .map((line) => line.replace(/\{([a-z_]+)\}/g, (_m, k: string) => String(values[k as PlaceholderKey] ?? "").trim()))
    .join("\n");
}

/** Placeholders a text uses (known ones only). */
export const placeholdersUsed = (src: string): PlaceholderKey[] => {
  const known = new Set<string>(PLACEHOLDERS.map((p) => p.key));
  return [...new Set([...String(src).matchAll(/\{([a-z_]+)\}/g)].map((m) => m[1]).filter((k) => known.has(k)))] as PlaceholderKey[];
};

export type Rendered = { html: string; toc: { id: string; text: string }[] };

export function renderPolicy(source: string, values: PlaceholderValues = {}): Rendered {
  const text = fillPlaceholders(stripHtml(source), values);
  const lines = text.split("\n");
  const html: string[] = [];
  const toc: { id: string; text: string }[] = [];
  const used = new Map<string, number>();
  let para: string[] = [];
  let list: { type: "ul" | "ol"; items: string[] } | null = null;
  const flushPara = () => {
    if (para.length) html.push(`<p>${para.map(inline).join("<br>")}</p>`);
    para = [];
  };
  const flushList = () => {
    if (list) html.push(`<${list.type}>${list.items.map((x) => `<li>${inline(x)}</li>`).join("")}</${list.type}>`);
    list = null;
  };
  for (const line of lines) {
    const t = line.trim();
    let m: RegExpExecArray | null;
    if (!t) {
      flushPara();
      flushList();
    } else if ((m = /^(#{1,3})\s+(.+)$/.exec(t))) {
      flushPara();
      flushList();
      const heading = m[2].replace(/\*\*/g, "");
      if (m[1].length === 1 || m[1].length === 2) {
        let id = slugify(heading);
        const n = used.get(id) ?? 0;
        used.set(id, n + 1);
        if (n) id += `-${n + 1}`;
        toc.push({ id, text: heading });
        html.push(`<h2 id="${id}">${inline(heading)}</h2>`);
      } else html.push(`<h3>${inline(heading)}</h3>`);
    } else if ((m = /^[-*•]\s+(.+)$/.exec(t))) {
      flushPara();
      if (list?.type !== "ul") {
        flushList();
        list = { type: "ul", items: [] };
      }
      list.items.push(m[1]);
    } else if ((m = /^\d+[.)]\s+(.+)$/.exec(t))) {
      flushPara();
      if (list?.type !== "ol") {
        flushList();
        list = { type: "ol", items: [] };
      }
      list.items.push(m[1]);
    } else {
      flushList();
      para.push(t);
    }
  }
  flushPara();
  flushList();
  return { html: html.join("\n"), toc };
}

/** The first sentence of the rendered text, for the meta description. */
export function plainSummary(source: string, values: PlaceholderValues = {}, max = 160): string {
  const t = fillPlaceholders(stripHtml(source), values)
    .split("\n")
    .map((l) => l.trim())
    .find((l) => l && !/^#{1,3}\s/.test(l) && !/^[-*•]\s/.test(l) && !/^\d+[.)]\s/.test(l));
  const plain = (t ?? "").replace(/\*\*/g, "").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1");
  return plain.length > max ? `${plain.slice(0, max - 1).trimEnd()}…` : plain;
}

export const isSafeSlug = (s: string) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s) && s.length <= 60;
