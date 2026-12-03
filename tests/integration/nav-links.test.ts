import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", async () => (await import("../support/mocks")).navigationMock);
vi.mock("next/headers", async () => (await import("../support/mocks")).headersMock);
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

import { getEngine } from "../../lib/db/core";
import { currentVersion, STALE_MESSAGE } from "@/lib/versioned";
import { saveNavLinks } from "@/app/admin/(app)/marketing/actions";
import { NAV_MAX, type NavLink } from "@/config/nav-links";
import { h, ID, resetState } from "../support/state";
import { seedStore } from "../support/seed";

const sql = () => getEngine().sqlite;
const link = (o: Partial<NavLink> = {}): NavLink => ({ id: "ambassador", label: "BECOME AN AMBASSADOR", href: "/ambassadors", enabled: true, menu: true, footer: true, ...o });
const form = (links: unknown[], version = currentVersion("pages_content", "nav_links")) => {
  const fd = new FormData();
  fd.set("payload", JSON.stringify(links));
  fd.set("version", String(version));
  return fd;
};
const saved = () => JSON.parse((sql().prepare("SELECT value FROM pages_content WHERE key = 'nav_links'").get() as { value: string }).value) as NavLink[];

beforeEach(async () => {
  resetState();
  await seedStore();
  sql().prepare("DELETE FROM pages_content").run();
  h.user = { id: ID.owner, email: "owner@t.test" };
});

describe("menu and footer links: save", () => {
  it("renames, reorders, hides and removes links, auditing each save", async () => {
    const shop = link({ id: "shop", label: "SHOP", href: "/#shop", footer: false });
    const a = link();
    expect(((await saveNavLinks(null, form([shop, a]))) as { ok?: string }).ok).toBeTruthy();
    expect(saved().map((l) => l.id)).toEqual(["shop", "ambassador"]);
    await saveNavLinks(null, form([a, shop])); // reorder
    expect(saved().map((l) => l.id)).toEqual(["ambassador", "shop"]);
    await saveNavLinks(null, form([{ ...a, label: "JOIN THE TEAM" }, shop])); // rename
    expect(saved()[0].label).toBe("JOIN THE TEAM");
    await saveNavLinks(null, form([{ ...a, enabled: false }, shop])); // hide
    expect(saved()[0].enabled).toBe(false);
    await saveNavLinks(null, form([shop])); // remove
    expect(saved()).toHaveLength(1);
    expect((sql().prepare("SELECT COUNT(*) c FROM audit_log WHERE action = 'content_nav_links'").get() as { c: number }).c).toBe(5);
  });

  it("refuses an empty label, a bad link, forbidden wording and too many links", async () => {
    expect(((await saveNavLinks(null, form([link({ label: "" })]))) as { error?: string }).error).toMatch(/label/);
    expect(((await saveNavLinks(null, form([link({ href: "javascript:alert(1)" })]))) as { error?: string }).error).toMatch(/link/);
    expect(((await saveNavLinks(null, form([link({ label: "LIMITED OFFER" })]))) as { error?: string }).error).toMatch(/not allowed/);
    expect(((await saveNavLinks(null, form(Array.from({ length: NAV_MAX + 1 }, (_, i) => link({ id: `l${i}` }))))) as { error?: string }).error).toMatch(/At most/);
    expect(sql().prepare("SELECT COUNT(*) c FROM pages_content WHERE key = 'nav_links'").get()).toEqual({ c: 0 });
  });

  it("a stale save is refused and changes nothing", async () => {
    await saveNavLinks(null, form([link({ label: "FIRST" })], 0));
    const r = (await saveNavLinks(null, form([link({ label: "SECOND" })], 0))) as { error?: string };
    expect(r.error).toBe(STALE_MESSAGE);
    expect(saved()[0].label).toBe("FIRST");
  });

  it("staff cannot save (403)", async () => {
    h.user = { id: ID.staff, email: "staff@t.test" };
    await expect(saveNavLinks(null, form([link()]))).rejects.toThrow("HTTP_403");
  });
});
