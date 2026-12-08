import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", async () => (await import("../support/mocks")).navigationMock);
vi.mock("next/headers", async () => (await import("../support/mocks")).headersMock);
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

import { getEngine } from "../../lib/db/core";
import { syncRealHoney } from "@/lib/seed";
import { saveTrustLine } from "@/app/admin/(app)/settings/actions";
import { getTrustLine } from "@/lib/trust-line";
import { copy } from "@/config/copy";
import { h, ID, resetState } from "../support/state";
import { seedStore } from "../support/seed";

const sql = () => getEngine().sqlite;
const product = (slug: string) => sql().prepare("SELECT description, seo_description, chips, faqs, why, version FROM products WHERE slug = ?").get(slug) as { description: string; seo_description: string | null; chips: string; faqs: string; why: string; version: number };

beforeEach(async () => {
  resetState();
  await seedStore();
  sql().prepare("DELETE FROM settings WHERE key LIKE 'config_sync%'").run();
  h.user = { id: ID.owner, email: "owner@t.test" };
});

describe('the live database moves to "100% real honey" without overwriting edits', () => {
  it("replaces only values that still equal the old default, and says exactly what it changed", async () => {
    sql().prepare("UPDATE products SET description = ?, chips = ?, why = ? WHERE slug = 'red-burn'").run(
      "Beetroot in real honey. Built for the long run, the long ride, the long grind.",
      JSON.stringify(["12 sachets", "Real honey"]),
      JSON.stringify([{ title: "Real honey base", text: "Smooth vanilla, made with real honey." }]),
    );
    sql().prepare("UPDATE products SET description = ? WHERE slug = 'gold'").run("Our own words about real honey, edited by the team.");
    sql().prepare("INSERT INTO pages_content (key, value, version) VALUES ('hero_slides', ?, 3)").run(JSON.stringify({ slides: [{ chips: ["12 SACHETS", "REAL HONEY"], sub: "Real honey in a sachet with the dose already set. Nothing to mix. Rip. Sip. Go." }] }));
    const log = await syncRealHoney();
    const red = product("red-burn");
    expect(red.description).toBe("Made with beetroot and 100% real honey. Built for the long run, the long ride, the long grind.");
    expect(JSON.parse(red.chips)).toEqual(["12 sachets", "100% real honey"]);
    expect(JSON.parse(red.why)).toEqual([{ title: "100% real honey", text: "Smooth vanilla, made with 100% real honey." }]);
    expect(red.version).toBeGreaterThan(1);
    expect(product("gold").description).toBe("Our own words about real honey, edited by the team."); // an edit stays
    const hero = JSON.parse((sql().prepare("SELECT value, version FROM pages_content WHERE key = 'hero_slides'").get() as { value: string }).value);
    expect(hero.slides[0]).toEqual({ chips: ["12 SACHETS", "100% REAL HONEY"], sub: "Made with 100% real honey, in a sachet with the dose already set. Nothing to mix. Rip. Sip. Go." });
    expect((sql().prepare("SELECT version FROM pages_content WHERE key = 'hero_slides'").get() as { version: number }).version).toBe(4);
    expect(log.join("\n")).toMatch(/product red-burn description: "Beetroot in real honey/);
    expect((sql().prepare("SELECT COUNT(*) n FROM audit_log WHERE action = 'real_honey_migrate'").get() as { n: number }).n).toBe(1);
  });

  it("runs once: an old wording typed later is the team's and stays", async () => {
    sql().prepare("UPDATE products SET chips = ? WHERE slug = 'gold'").run(JSON.stringify(["Real honey"]));
    expect((await syncRealHoney()).length).toBe(1);
    sql().prepare("UPDATE products SET chips = ? WHERE slug = 'gold'").run(JSON.stringify(["Real honey"]));
    expect(await syncRealHoney()).toEqual([]);
    expect(JSON.parse(product("gold").chips)).toEqual(["Real honey"]);
  });
});

describe("the trust line setting", () => {
  const fd = (o: Record<string, string>) => {
    const f = new FormData();
    for (const [k, v] of Object.entries(o)) f.set(k, v);
    return f;
  };
  it("defaults to the three confirmed phrases, saves sentence case, refuses capitals, empty and stale saves, and resets", async () => {
    expect(getTrustLine()).toEqual(["100% real honey", "Halal certified", "Cash on delivery"]);
    expect(copy().product.trust).toEqual(getTrustLine());
    expect(await saveTrustLine(null, fd({ version: "0", trust1: "100% REAL HONEY", trust2: "Halal certified", trust3: "Cash on delivery" }))).toMatchObject({ error: expect.stringMatching(/sentence case/) });
    expect(await saveTrustLine(null, fd({ version: "0", trust1: "", trust2: "Halal certified", trust3: "Cash on delivery" }))).toMatchObject({ error: expect.stringMatching(/empty/) });
    expect(await saveTrustLine(null, fd({ version: "0", trust1: "100% real honey", trust2: "Halal certified", trust3: "Pay on delivery" }))).toMatchObject({ ok: expect.any(String) });
    expect(getTrustLine()).toEqual(["100% real honey", "Halal certified", "Pay on delivery"]);
    expect(await saveTrustLine(null, fd({ version: "0", trust1: "a", trust2: "b", trust3: "c" }))).toMatchObject({ error: expect.stringMatching(/changed|open|newer|refresh/i) }); // stale form
    expect((sql().prepare("SELECT COUNT(*) n FROM audit_log WHERE action = 'settings_trust_line'").get() as { n: number }).n).toBe(1);
    expect(await saveTrustLine(null, fd({ version: "1", reset_trust: "on" }))).toMatchObject({ ok: expect.any(String) });
    expect(getTrustLine()).toEqual(copy().product.trust);
  });
});
