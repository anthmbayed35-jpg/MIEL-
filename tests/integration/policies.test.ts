import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", async () => (await import("../support/mocks")).navigationMock);
vi.mock("next/headers", async () => (await import("../support/mocks")).headersMock);
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { getEngine } from "../../lib/db/core";
import { createPolicy, markPolicyReviewed, resetPolicy, restorePolicyVersion, savePolicy, setMessageReadAction, togglePublished } from "@/app/admin/(app)/policies/actions";
import { saveBusinessDetails } from "@/app/admin/(app)/settings/actions";
import { submitContact } from "@/app/actions/contact";
import { PolicyArticle } from "@/components/policy/PolicyArticle";
import { POLICY_DEFAULTS } from "@/config/policy-defaults";
import { fillPlaceholders, plainSummary, renderPolicy, stripHtml } from "@/lib/policy-text";
import { ensureDefaultPolicies, getPolicyBySlug, listMessages, listPolicies, listVersions, missingBusinessDetails, placeholderValues, policyLinks, unreadMessages } from "@/lib/policies";
import { h, ID, reqHeaders, resetState } from "../support/state";
import { seedStore } from "../support/seed";

const sql = () => getEngine().sqlite;
let ip = 1;
const fd = (o: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.set(k, v);
  return f;
};
beforeEach(async () => {
  resetState();
  await seedStore();
  sql().prepare("DELETE FROM policy_pages").run();
  sql().prepare("DELETE FROM contact_messages").run();
  sql().prepare("DELETE FROM settings WHERE key IN ('business', 'policies')").run();
  h.user = { id: ID.manager, email: "manager@t.test" };
  reqHeaders["x-forwarded-for"] = `10.9.9.${ip++}`;
});

describe("the text renderer is safe and fills placeholders", () => {
  it("removes scripts, tags and event handlers, escapes the rest, and keeps only safe links", () => {
    const evil = `## Hello <script>alert(1)</script>\n<img src=x onerror=alert(1)>**bold** <b onclick="x()">tag</b>\n[bad](javascript:alert(1)) [ok](https://example.com) [site](/contact)\n<scr<script>ipt>alert(2)</scr</script>ipt>`;
    const { html } = renderPolicy(evil);
    expect(html).not.toMatch(/<script|<img|onerror|onclick|javascript:|<b[ >]/i);
    expect(html).not.toContain("alert(1)");
    expect(html).toContain("<strong>bold</strong>");
    expect(html).toContain('<a href="https://example.com" target="_blank" rel="noopener noreferrer">ok</a>');
    expect(html).toContain('<a href="/contact">site</a>');
    expect(html).toContain("bad"); // the text stays, the link goes
    expect(stripHtml("<script>x</script>a<style>b</style>c")).toBe("ac");
    // everything that reaches the page is one of the tags the renderer builds
    for (const tag of html.match(/<\/?[a-z0-9]+/gi) ?? []) expect(["<h2", "</h2", "<p", "</p", "<ul", "</ul", "<ol", "</ol", "<li", "</li", "<strong", "</strong", "<a", "</a", "<br", "<h3", "</h3"]).toContain(tag.toLowerCase());
  });

  it("headings, lists and a table of contents", () => {
    const r = renderPolicy("## One\ntext\n\n## Two\n- a\n- b\n\n1. x\n2. y\n\n### Sub");
    expect(r.html).toContain('<h2 id="one">One</h2>');
    expect(r.html).toContain("<ul><li>a</li><li>b</li></ul>");
    expect(r.html).toContain("<ol><li>x</li><li>y</li></ol>");
    expect(r.html).toContain("<h3>Sub</h3>");
    expect(r.toc).toEqual([{ id: "one", text: "One" }, { id: "two", text: "Two" }]);
  });

  it("fills placeholders and hides a line whose value is empty (never shows braces)", () => {
    const t = "Fee: {delivery_fee}\nAreas: {delivery_areas}\nPhone: {contact_phone}\nWeird {nope} line";
    const out = fillPlaceholders(t, { delivery_fee: "$5", delivery_areas: "", contact_phone: "03 123 456" });
    expect(out).toBe("Fee: $5\nPhone: 03 123 456");
    expect(renderPolicy(t, { delivery_fee: "$5" }).html).not.toMatch(/\{|\}/);
    expect(plainSummary("## H\nFirst sentence here. More.", {})).toBe("First sentence here. More.");
  });
});

describe("the default pages", () => {
  it("are seeded once, flagged as drafts, in the footer group, and never overwrite an edit", () => {
    expect(ensureDefaultPolicies()).toBe(7);
    const slugs = listPolicies().map((p) => p.slug);
    expect(slugs).toEqual(["shipping", "returns", "privacy", "terms", "cookies", "health-safety", "contact"]);
    expect(listPolicies().every((p) => p.draftReview && p.published && p.builtin)).toBe(true);
    expect(policyLinks().map((l) => l.href)).toContain("/contact");
    expect(policyLinks().map((l) => l.href)).toContain("/policies/health-safety");
    const p = getPolicyBySlug("shipping")!;
    sql().prepare("UPDATE policy_pages SET body = 'My own words', title = 'My shipping' WHERE id = ?").run(p.id);
    expect(ensureDefaultPolicies()).toBe(0); // a later deploy
    expect(getPolicyBySlug("shipping")).toMatchObject({ body: "My own words", title: "My shipping" });
    sql().prepare("DELETE FROM policy_pages WHERE slug = 'cookies'").run();
    expect(ensureDefaultPolicies()).toBe(1); // only the missing one comes back
    expect(getPolicyBySlug("shipping")!.body).toBe("My own words");
  });

  it("keeps a text the team already wrote in the old Settings box, not as a draft", () => {
    sql().prepare("INSERT INTO settings (key, value) VALUES ('policies', ?)").run(JSON.stringify({ shipping: "We deliver in 2 days.", returns: "", privacy: "", terms: "" }));
    ensureDefaultPolicies();
    expect(getPolicyBySlug("shipping")).toMatchObject({ body: "We deliver in 2 days.", draftReview: false });
    expect(getPolicyBySlug("returns")!.draftReview).toBe(true);
  });

  it("say what the product records say, make no claims, and use only the placeholders that exist", () => {
    const all = POLICY_DEFAULTS.map((p) => p.body).join("\n");
    expect(all).toContain("150 mg of caffeine per sachet");
    expect(all).toContain("5 g of creatine per sachet");
    expect(all).toContain("not for infants under 12 months");
    expect(all).toMatch(/not intended to diagnose, treat, cure or prevent any disease/);
    expect(all).not.toMatch(/guarantee|boost|transform|fat loss|lose weight|muscle gain|limited time|hurry|last chance/i);
    for (const m of all.matchAll(/\{([a-z_]+)\}/g)) expect(Object.keys(placeholderValues("2026-01-01T00:00:00Z"))).toContain(m[1]);
  });
});

describe("editing, versions, reset, custom pages", () => {
  beforeEach(() => void ensureDefaultPolicies());

  it("saves sanitized text, moves 'last updated', keeps the newest 10 versions and restores one", async () => {
    const p = getPolicyBySlug("returns")!;
    sql().prepare("UPDATE policy_pages SET updated_at = '2020-01-01T00:00:00.000Z' WHERE id = ?").run(p.id);
    const r = await savePolicy(null, fd({ id: p.id, version: String(p.version), title: "Returns", body: "## Rule\nNo opened food.<script>alert(1)</script>", published: "on" }));
    expect(r).toMatchObject({ ok: expect.any(String) });
    const after = getPolicyBySlug("returns")!;
    expect(after.body).toBe("## Rule\nNo opened food.");
    expect(after.body).not.toContain("script");
    expect(after.updatedAt > "2020-01-01").toBe(true);
    expect(after.version).toBe(p.version + 1);
    // a stale form is refused
    expect(await savePolicy(null, fd({ id: p.id, version: String(p.version), title: "x", body: "y", published: "on" }))).toMatchObject({ error: expect.stringMatching(/changed somewhere else/) });
    expect(await savePolicy(null, fd({ id: p.id, version: String(after.version), title: "", body: "y" }))).toMatchObject({ error: expect.stringMatching(/title/) });

    // 12 more saves: only the newest 10 versions remain
    let v = after.version;
    for (let i = 0; i < 12; i++) {
      await savePolicy(null, fd({ id: p.id, version: String(v), title: "Returns", body: `Text number ${i}`, published: "on" }));
      v++;
    }
    const versions = listVersions(p.id);
    expect(versions).toHaveLength(10);
    expect(versions[0].body).toBe("Text number 11");
    const old = versions[5];
    expect(await restorePolicyVersion(null, fd({ id: p.id, versionId: old.id }))).toMatchObject({ ok: expect.any(String) });
    expect(getPolicyBySlug("returns")!.body).toBe(old.body);
    expect(listVersions(p.id)[0].body).toBe(old.body);
    expect(listVersions(p.id)).toHaveLength(10);
    expect((sql().prepare("SELECT COUNT(*) n FROM audit_log WHERE action IN ('policy_save', 'policy_restore')").get() as { n: number }).n).toBeGreaterThan(10);
  });

  it("resets a built-in page to its default (a draft again) and keeps the old text in the versions", async () => {
    const p = getPolicyBySlug("terms")!;
    await savePolicy(null, fd({ id: p.id, version: String(p.version), title: "Terms", body: "Mine", published: "on" }));
    await markPolicyReviewed(null, fd({ id: p.id }));
    expect(getPolicyBySlug("terms")).toMatchObject({ body: "Mine", draftReview: false });
    expect(await resetPolicy(null, fd({ id: p.id }))).toMatchObject({ ok: expect.any(String) });
    const reset = getPolicyBySlug("terms")!;
    expect(reset.body).toBe(POLICY_DEFAULTS.find((d) => d.slug === "terms")!.body.trim());
    expect(reset.draftReview).toBe(true);
    expect(listVersions(p.id).some((x) => x.body === "Mine")).toBe(true);
  });

  it("publish toggle hides a page everywhere; custom pages validate their address and join the footer group", async () => {
    const p = getPolicyBySlug("cookies")!;
    await togglePublished(null, fd({ id: p.id, to: "0" }));
    expect(policyLinks().map((l) => l.slug)).not.toContain("cookies");
    await togglePublished(null, fd({ id: p.id, to: "1" }));
    expect(policyLinks().map((l) => l.slug)).toContain("cookies");

    for (const slug of ["Bad Slug", "terms", "policies", "a/b", ""]) expect(await createPolicy(null, fd({ title: "T", slug, body: "Text" })), slug).toMatchObject({ error: expect.any(String) });
    await expect(createPolicy(null, fd({ title: "Gift cards", slug: "gift-cards", body: "## Gifts\nNone yet.<script>x</script>", published: "on" }))).rejects.toThrow(/NEXT_REDIRECT:\/admin\/policies\//);
    const c = getPolicyBySlug("gift-cards")!;
    expect(c).toMatchObject({ builtin: false, published: true, title: "Gift cards" });
    expect(c.body).not.toContain("script");
    expect(policyLinks().at(-1)).toMatchObject({ slug: "gift-cards", href: "/policies/gift-cards" });
    expect(await createPolicy(null, fd({ title: "Again", slug: "gift-cards", body: "x" }))).toMatchObject({ error: expect.stringMatching(/already exists/) });
    expect(await resetPolicy(null, fd({ id: c.id }))).toMatchObject({ error: expect.any(String) }); // no default for a custom page
  });
});

describe("business details and placeholders", () => {
  beforeEach(() => void ensureDefaultPolicies());

  it("nothing is guessed: the unknown ones are empty, the warning lists them, and filling them in fills the page", async () => {
    const v = placeholderValues("2026-03-01T00:00:00Z");
    expect(v.delivery_time).toBe("");
    expect(v.business_address).toBe("");
    expect(v.delivery_fee).toMatch(/^\$\d/);
    const missing = missingBusinessDetails().map((m) => m.key);
    expect(missing).toEqual(expect.arrayContaining(["delivery_time", "delivery_areas", "return_window", "refund_method", "business_address"]));
    expect(missing).not.toContain("delivery_fee");
    const page = getPolicyBySlug("shipping")!;
    const before = renderToStaticMarkup(createElement(PolicyArticle, { page }));
    expect(before).not.toMatch(/\{[a-z_]+\}/);
    expect(before).not.toContain("Estimated delivery time");
    expect(before).toContain("Delivery costs $");
    expect(before).toContain("Last updated");

    h.user = { id: ID.owner, email: "owner@t.test" };
    const biz = { version: "0", business_name: "MIEL+ Lebanon", business_address: "Main road, Hayata", contact_email: "hi@example.com", contact_phone: "03 123 456", whatsapp: "96170123456", business_hours: "", delivery_time: "1 to 3 working days", delivery_areas: "all of Lebanon", delivery_attempts: "2", lbp_rate: "", return_window: "48 hours", refund_method: "cash", };
    expect(await saveBusinessDetails(null, fd(biz))).toMatchObject({ ok: expect.any(String) });
    const after = renderToStaticMarkup(createElement(PolicyArticle, { page: getPolicyBySlug("shipping")! }));
    expect(after).toContain("Estimated delivery time: 1 to 3 working days.");
    expect(after).toContain("We try up to 2 times.");
    expect(after).toContain("https://wa.me/96170123456");
    expect(after).not.toContain("Lebanese pound rate"); // still empty: the line is hidden
    expect(missingBusinessDetails().map((m) => m.key)).not.toContain("delivery_time");
    expect(await saveBusinessDetails(null, fd({ ...biz, version: "1", whatsapp: "12" }))).toMatchObject({ error: expect.stringMatching(/WhatsApp/) });
  });
});

describe("the contact form", () => {
  it("saves a message, validates, catches bots and rate limits; the admin marks it read", async () => {
    reqHeaders["x-forwarded-for"] = "10.77.0.1";
    expect(await submitContact(null, fd({ name: "", phone: "", message: "Hello there" }))).toMatchObject({ error: expect.stringMatching(/name/) });
    expect(await submitContact(null, fd({ name: "Mira", phone: "12", message: "Hello there" }))).toMatchObject({ error: expect.stringMatching(/phone/) });
    expect(await submitContact(null, fd({ name: "Mira", phone: "", message: "hi" }))).toMatchObject({ error: expect.stringMatching(/message/) });
    expect(await submitContact(null, fd({ name: "Bot", phone: "", message: "buy now please", website: "http://spam" }))).toMatchObject({ ok: expect.any(String) });
    expect(listMessages()).toHaveLength(0); // the bot's message was dropped
    const ok = await submitContact(null, fd({ name: "Mira <b>K</b>", phone: "03 123 456", message: "Do you deliver to Zahle? <script>x</script>" }));
    expect(ok).toMatchObject({ ok: expect.any(String) });
    const [m] = listMessages();
    expect(m).toMatchObject({ name: "Mira K", phone: "+9613123456", isRead: false });
    expect(m.message).not.toContain("script");
    expect(unreadMessages()).toBe(1);
    expect(await setMessageReadAction(null, fd({ id: m.id, read: "1" }))).toMatchObject({ ok: expect.any(String) });
    expect(unreadMessages()).toBe(0);
    for (let i = 0; i < 6; i++) await submitContact(null, fd({ name: "Mira", phone: "", message: "Another message " + i }));
    expect(await submitContact(null, fd({ name: "Mira", phone: "", message: "one more message" }))).toMatchObject({ error: expect.stringMatching(/Too many/) });
  });
});
