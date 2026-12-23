import AxeBuilder from "@axe-core/playwright";
import type { ConsoleMessage, Page, Request, Response } from "@playwright/test";

/**
 * The mobile audit: everything that makes a page break or feel bad on a phone, measured in the real browser on a production build.
 * `auditPage` returns a list of findings (empty = clean). Used by tests/e2e/mobile.spec.ts (the permanent suite) and the one-off full audit
 * (MOBILE_FULL=1). Rules (documented in docs/MOBILE-AUDIT.md):
 *  - no horizontal overflow (document, and any element sticking out that is not inside an intentional scroller or a clipped box)
 *  - viewport meta present and zoom never blocked
 *  - form fields 16px or larger (iOS zooms the page into smaller ones), running text 16px with line-height 1.4+, any text 13px+
 *  - tap targets 48x48 and 8px apart (inline links inside a sentence are exempt, as in WCAG)
 *  - a fixed bar never covers the bottom of the page; text cut with an ellipsis can still be read (title or aria-label)
 *  - images have alt, no console errors or warnings, no failed or 4xx/5xx requests, no uncaught errors
 *  - CLS 0.05 or less, axe-core without critical or serious violations (WCAG 2 A/AA, includes contrast)
 */
export type Finding = { page: string; viewport: string; state: string; kind: string; detail: string };

/** Layout-shift recorder; call once per page object before the first navigation. */
export async function installProbes(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __cls: number };
    w.__cls = 0;
    try {
      new PerformanceObserver((l) => {
        for (const e of l.getEntries() as unknown as { value: number; hadRecentInput: boolean }[]) if (!e.hadRecentInput) w.__cls += e.value;
      }).observe({ type: "layout-shift", buffered: true });
    } catch {}
  });
}

/** Collects console, network and script errors while `run` executes. */
export async function withErrorWatch<T>(page: Page, run: () => Promise<T>): Promise<{ result: T; errors: { kind: string; detail: string }[] }> {
  const errors: { kind: string; detail: string }[] = [];
  const origin = () => new URL(page.url() || "http://localhost:3401").origin;
  const onConsole = (m: ConsoleMessage) => {
    if ((m.type() === "error" || m.type() === "warning") && !/status of 404/.test(m.text())) errors.push({ kind: `console.${m.type()}`, detail: m.text().slice(0, 240) });
  };
  const onError = (e: Error) => errors.push({ kind: "pageerror", detail: e.message.slice(0, 240) });
  const onResponse = (r: Response) => {
    const u = new URL(r.url());
    if (u.origin === origin() && r.status() >= 400 && !r.url().endsWith("/favicon.ico") && r.request().resourceType() !== "document") errors.push({ kind: "http", detail: `${r.status()} ${u.pathname}` });
  };
  const onFail = (r: Request) => {
    if (r.failure()?.errorText !== "net::ERR_ABORTED" && !/NS_BINDING_ABORTED|cancelled|aborted/i.test(r.failure()?.errorText ?? "")) errors.push({ kind: "requestfailed", detail: `${r.url().slice(0, 120)} ${r.failure()?.errorText}` });
  };
  page.on("console", onConsole);
  page.on("pageerror", onError);
  page.on("response", onResponse);
  page.on("requestfailed", onFail);
  try {
    return { result: await run(), errors };
  } finally {
    page.off("console", onConsole);
    page.off("pageerror", onError);
    page.off("response", onResponse);
    page.off("requestfailed", onFail);
  }
}

/** Scroll the page once so lazy images and reveal animations run, then back to the top. */
export async function settle(page: Page) {
  await page.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += 600) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 40));
    }
    window.scrollTo(0, 0);
  });
  await page.waitForTimeout(500);
}

type Raw = { kind: string; detail: string };

export async function auditDom(page: Page, fonts = true): Promise<Raw[]> {
  return page.evaluate((fonts) => {
    const out: { kind: string; detail: string }[] = [];
    const add = (kind: string, detail: string) => out.push({ kind, detail: detail.slice(0, 200) });
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const touch = vw < 1024; // phones and tablets: tap targets and running-text size rules
    // phones on the storefront use the compact scale (app/globals.css PHONE SCALE): mono labels from 12px, tap targets from 44px
    const compact = vw <= 480 && !!document.querySelector("[data-store]");
    const minLabel = compact ? 12 : 13;
    const minTap = compact ? 44 : 48;
    const sel = (el: Element) => {
      const e = el as HTMLElement;
      const id = e.id ? `#${e.id}` : "";
      const cls = typeof e.className === "string" ? e.className.trim().split(/\s+/).filter((c) => !c.includes(":") && !c.includes("[")).slice(0, 2).join(".") : "";
      const txt = (e.getAttribute("aria-label") || e.textContent || e.getAttribute("name") || "").trim().replace(/\s+/g, " ").slice(0, 28);
      return `${e.tagName.toLowerCase()}${id}${cls ? "." + cls : ""} "${txt}"`;
    };
    const hiddenAncestor = (el: Element) => !!el.closest("[aria-hidden='true'],[inert],[hidden],.sr-only,details:not([open]) > :not(summary)");
    const shown = (el: Element) => {
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && cs.display !== "none" && Number(cs.opacity) > 0.02;
    };
    // Overflow is judged per element. A real scroller (overflow auto or scroll: carousels, the status tabs) may hold wider content. A box that
    // only CLIPS (overflow hidden or clip: the admin root, cards) hides whatever sticks out, which is still a defect for fields and text.
    const scroller = (el: Element) => {
      for (let p = el.parentElement; p && p !== document.body && p !== document.documentElement; p = p.parentElement) if (/(auto|scroll)/.test(getComputedStyle(p).overflowX)) return true;
      return false;
    };
    const clipper = (el: Element, r: DOMRect) => {
      for (let p = el.parentElement; p && p !== document.body && p !== document.documentElement; p = p.parentElement) {
        const ox = getComputedStyle(p).overflowX;
        if (/(auto|scroll)/.test(ox)) return null;
        if (/(hidden|clip)/.test(ox)) {
          const pr = p.getBoundingClientRect();
          if (r.right > pr.right + 1.5 || r.left < pr.left - 1.5) return p;
        }
      }
      return null;
    };

    // viewport meta
    const meta = document.querySelector('meta[name="viewport"]')?.getAttribute("content") ?? "";
    if (!/width=device-width/.test(meta)) add("viewport-meta", `missing or wrong: "${meta}"`);
    if (/user-scalable\s*=\s*(no|0)|maximum-scale\s*=\s*1(\.0)?\b/.test(meta)) add("zoom-blocked", meta);

    // horizontal overflow
    const over = document.documentElement.scrollWidth - vw;
    if (over > 1) add("overflow", `document is ${over}px wider than the screen`);
    let n = 0;
    const flagged = new Set<Element>();
    for (const el of document.querySelectorAll("body *")) {
      if (n >= 8) break;
      if (!shown(el) || hiddenAncestor(el) || el.closest(".ticker,.ticker-track,.marquee-track,.strip-run,svg,picture")) continue;
      if (el.tagName === "SOURCE" || el.tagName === "PATH") continue;
      const pos = getComputedStyle(el).position;
      if (pos === "fixed" && !el.closest("main,form")) continue;
      let skip = false;
      for (let p = el.parentElement; p; p = p.parentElement) if (flagged.has(p)) skip = true;
      if (skip) continue;
      const r = el.getBoundingClientRect();
      const clip = clipper(el, r);
      if (clip) {
        flagged.add(el);
        add("clipped-by-container", `${sel(el)} sticks out of ${sel(clip)} (${Math.round(r.left)}..${Math.round(r.right)} in ${Math.round(clip.getBoundingClientRect().left)}..${Math.round(clip.getBoundingClientRect().right)})`);
        n++;
      } else if ((r.right > vw + 1 || r.left < -1) && !scroller(el)) {
        flagged.add(el);
        add("element-overflow", `${sel(el)} spans ${Math.round(r.left)}..${Math.round(r.right)} of ${vw}`);
        n++;
      }
    }

    // form fields: 16px or larger
    for (const el of document.querySelectorAll<HTMLElement>("input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=range]):not([type=file]):not([type=submit]):not([type=button]),select,textarea")) {
      if (!shown(el) || hiddenAncestor(el)) continue;
      const fs = parseFloat(getComputedStyle(el).fontSize);
      if (fs < 16) add("input-font", `${sel(el)} is ${fs}px (iOS zooms below 16px)`);
    }

    // text sizes
    const seen = new Set<string>();
    for (const el of document.querySelectorAll<HTMLElement>("body *")) {
      if (!shown(el) || hiddenAncestor(el) || el.closest("svg,script,style,noscript,.ticker-track,.marquee-track")) continue;
      const own = [...el.childNodes].filter((c) => c.nodeType === 3).map((c) => c.textContent ?? "").join("").trim();
      if (own.length < 2) continue;
      const cs = getComputedStyle(el);
      const fs = parseFloat(cs.fontSize);
      const mono = /space mono/i.test(cs.fontFamily);
      const key = `${el.tagName}${Math.round(fs)}${mono}`;
      if (mono && fs < minLabel) {
        if (!seen.has(key)) add("mono-font", `${sel(el)} is ${fs}px (mono labels need ${minLabel}px)`);
        seen.add(key);
      } else if (!mono && own.length >= 60 && touch && fonts) {
        const heading = /^H[1-6]$/.test(el.tagName);
        const lh = cs.lineHeight === "normal" ? 1.2 : parseFloat(cs.lineHeight) / fs;
        if (fs < 16 && !seen.has(key)) add("body-font", `${sel(el)} is ${fs}px (running text needs 16px)`);
        else if (lh < 1.4 && !heading && !seen.has("lh" + key)) add("line-height", `${sel(el)} line-height ${lh.toFixed(2)} (needs 1.4)`);
        seen.add(key);
        seen.add("lh" + key);
      } else if (!mono && fs < minLabel && !seen.has(key)) {
        add("small-text", `${sel(el)} is ${fs}px (nothing under ${minLabel}px)`);
        seen.add(key);
      }
    }

    // tap targets: 48x48, 8px apart; inline links inside a sentence are exempt
    const targets: { el: HTMLElement; r: DOMRect }[] = [];
    for (const el of document.querySelectorAll<HTMLElement>("a[href],button,input:not([type=hidden]),select,textarea,summary,[role=button],[role=tab],[role=menuitem]")) {
      if (hiddenAncestor(el)) continue;
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      if (el instanceof HTMLInputElement && (el.type === "checkbox" || el.type === "radio" || el.type === "file")) {
        const lr = el.closest("label")?.getBoundingClientRect();
        if (lr && lr.width >= minTap - 0.5 && lr.height >= minTap - 0.5) continue;
        if (el.type === "file") continue;
      }
      if (!r.width || !r.height || cs.visibility === "hidden" || cs.display === "none") continue;
      if (r.bottom < 0 || r.top > document.documentElement.scrollHeight) continue;
      if (r.right <= 2 || r.left >= vw - 2) continue; // scrolled out of a carousel: not tappable now
      const cx = Math.min(Math.max(r.left + r.width / 2, 0), vw - 1);
      const cy = r.top + r.height / 2;
      if (cy >= 0 && cy < vh) {
        const topEl = document.elementFromPoint(cx, cy); // covered by an open menu, drawer or sheet: not tappable now
        if (topEl && !el.contains(topEl) && !topEl.contains(el)) continue;
      }
      if (el.tagName === "A") {
        const p = el.parentElement;
        const inline = p && /^(P|LI|TD|DD|SPAN|SMALL|EM|STRONG|LABEL)$/.test(p.tagName) && (p.textContent ?? "").trim().length > (el.textContent ?? "").trim().length + 4;
        if (inline) continue;
      }
      if (el.classList.contains("skip-link")) continue;
      targets.push({ el, r });
      if (touch && (r.height < minTap - 0.5 || r.width < minTap - 0.5)) add("tap-size", `${sel(el)} ${Math.round(r.width)}x${Math.round(r.height)}`);
    }
    const pinned = (el: Element) => {
      for (let p: Element | null = el; p; p = p.parentElement) {
        const pos = getComputedStyle(p).position;
        if (pos === "fixed" || pos === "sticky") return true;
      }
      return false;
    };
    let gaps = 0;
    for (let i = 0; i < targets.length && gaps < 6; i++)
      for (let j = i + 1; j < targets.length && gaps < 6; j++) {
        const a = targets[i];
        const b = targets[j];
        if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
        if (a.el.closest('[aria-roledescription="slide"]') || b.el.closest('[aria-roledescription="slide"]')) continue; // carousel slides sit edge to edge on purpose (they have dots and arrows)
        if (pinned(a.el) !== pinned(b.el)) continue; // a fixed bar over scrolling content is covered by the bar-covers-content check
        const within = (x: DOMRect, y: DOMRect) => x.left >= y.left - 1 && x.right <= y.right + 1 && x.top >= y.top - 1 && x.bottom <= y.bottom + 1;
        if (within(a.r, b.r) || within(b.r, a.r)) continue; // a control on top of a stretched link or button
        const dx = Math.max(a.r.left, b.r.left) - Math.min(a.r.right, b.r.right); // negative = they overlap in x
        const dy = Math.max(a.r.top, b.r.top) - Math.min(a.r.bottom, b.r.bottom);
        const gapX = dx >= 0 && dy < 0 ? dx : null; // side by side
        const gapY = dy >= 0 && dx < 0 ? dy : null; // stacked
        const g = gapX ?? gapY;
        if (!touch) continue;
        if (g !== null && g < 7.5) {
          add("tap-gap", `${sel(a.el)} and ${sel(b.el)} are ${Math.round(g)}px apart`);
          gaps++;
        } else if (dx < 0 && dy < 0 && Math.min(-dx, -dy) > 2) {
          // overlapping targets: only a problem when neither is a stretched link over the other
          add("tap-overlap", `${sel(a.el)} overlaps ${sel(b.el)}`);
          gaps++;
        }
      }

    // fixed or sticky bars covering the end of the page
    const bars = [...document.querySelectorAll<HTMLElement>("body *")].filter((el) => {
      if (hiddenAncestor(el)) return false;
      const cs = getComputedStyle(el);
      if (cs.position !== "fixed" || !shown(el)) return false;
      const r = el.getBoundingClientRect();
      return r.bottom >= vh - 2 && r.height < vh * 0.5 && r.width > vw * 0.4;
    });
    if (bars.length) {
      window.scrollTo(0, document.documentElement.scrollHeight);
      const top = Math.min(...bars.map((b) => b.getBoundingClientRect().top));
      let bottom = 0;
      for (const el of document.querySelectorAll<HTMLElement>("main *, footer *, form *, body > div *")) {
        if (!shown(el) || hiddenAncestor(el) || bars.some((b) => b.contains(el))) continue;
        const cs = getComputedStyle(el);
        if (cs.position === "fixed") continue;
        const r = el.getBoundingClientRect();
        if (r.height > vh) continue;
        const txt = (el.children.length === 0 && (el.textContent ?? "").trim().length > 0) || ["BUTTON", "INPUT", "A", "IMG"].includes(el.tagName);
        if (txt && r.bottom > bottom && r.top < vh) bottom = r.bottom;
      }
      if (bottom > top + 2) add("bar-covers-content", `a fixed bar (${sel(bars[0])}) covers the last ${Math.round(bottom - top)}px of the page`);
      for (const b of bars) {
        const pb = parseFloat(getComputedStyle(b).paddingBottom);
        const styleSrc = b.outerHTML.slice(0, 600) + getComputedStyle(b).bottom;
        void pb;
        void styleSrc;
      }
      window.scrollTo(0, 0);
    }

    // text cut with an ellipsis must still be readable
    let cut = 0;
    for (const el of document.querySelectorAll<HTMLElement>("body *")) {
      if (cut >= 4) break;
      if (!shown(el) || hiddenAncestor(el)) continue;
      const cs = getComputedStyle(el);
      if (cs.textOverflow === "ellipsis" && el.scrollWidth > el.clientWidth + 2 && !el.title && !el.getAttribute("aria-label") && !el.closest("[title]")) {
        add("truncated-text", `${sel(el)} is cut off with no title`);
        cut++;
      }
    }

    // images
    for (const img of document.images) {
      if (!img.hasAttribute("alt") && shown(img)) add("img-alt", img.currentSrc.slice(-60));
      if (img.complete && img.naturalWidth === 0 && img.currentSrc) add("broken-image", img.currentSrc.slice(-80));
    }
    // junk text
    const junk = document.body.innerText.match(/\bundefined\b|\bNaN\b|\[object Object\]/);
    if (junk) add("junk-text", `"${junk[0]}" appears on the page`);
    if (!document.title.trim()) add("title", "empty <title>");
    return out;
  }, fonts);
}

/** Full audit of the page as it is now: DOM rules, layout shift and axe-core. */
export async function auditPage(page: Page, where: { page: string; viewport: string; state: string }, opts: { axe?: boolean; cls?: boolean; fonts?: boolean } = {}): Promise<Finding[]> {
  const f: Finding[] = [];
  const add = (kind: string, detail: string) => f.push({ ...where, kind, detail: detail.slice(0, 240) });
  for (const r of await auditDom(page, opts.fonts !== false)) add(r.kind, r.detail);
  const cls = await page.evaluate(() => (window as unknown as { __cls?: number }).__cls ?? 0);
  if (opts.cls !== false && cls > 0.05) add("cls", `layout shift ${cls.toFixed(3)} (limit 0.05)`);
  if (opts.axe !== false) {
    try {
      const res = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      for (const v of res.violations.filter((x) => x.impact === "critical" || x.impact === "serious"))
        add(`axe:${v.id}`, `${v.impact}: ${v.help} (${v.nodes.length}) e.g. ${v.nodes[0]?.target.join(" ").slice(0, 80)} ${JSON.stringify((v.nodes[0]?.any[0]?.data as Record<string, unknown> | undefined) ? { fg: (v.nodes[0].any[0].data as Record<string, unknown>).fgColor, bg: (v.nodes[0].any[0].data as Record<string, unknown>).bgColor, ratio: (v.nodes[0].any[0].data as Record<string, unknown>).contrastRatio } : {})}`);
    } catch (e) {
      add("axe-error", (e as Error).message.slice(0, 120));
    }
  }
  return f;
}
