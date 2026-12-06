import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", async () => (await import("../support/mocks")).navigationMock);
vi.mock("next/headers", async () => (await import("../support/mocks")).headersMock);
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

import { getEngine } from "../../lib/db/core";
import { syncProductNames } from "@/lib/seed";
import { resetState } from "../support/state";
import { seedStore } from "../support/seed";

const sql = () => getEngine().sqlite;
let S: Awaited<ReturnType<typeof seedStore>>;
beforeEach(async () => {
  resetState();
  S = await seedStore();
  sql().prepare("DELETE FROM pages_content").run();
  sql().prepare("DELETE FROM settings WHERE key LIKE 'config_sync%'").run();
});

const slide = (id: string, name: string, headline: string, extra: Record<string, unknown> = {}) => ({ id, name, enabled: true, headline, text: "my own line", buttonLabel: `SHOP ${name}`, buttonHref: "/x", ...extra });
const save = (slides: unknown[]) => sql().prepare("INSERT INTO pages_content (key, value, version) VALUES ('hero_slides', ?, 5)").run(JSON.stringify({ settings: {}, slides }));
const rec = () => {
  const r = sql().prepare("SELECT value, version FROM pages_content WHERE key = 'hero_slides'").get() as { value: string; version: number };
  return { slides: JSON.parse(r.value).slides as Record<string, string>[], version: r.version };
};

describe("the product names replace the old default headlines on the live database", () => {
  it("changes only slides whose second line still holds an old default (claims-on tagline, COPY_CLAIMS=off fallback, GOLD's short form) and says exactly what it did", async () => {
    save([
      slide("a", "RED BURN", "RED BURN\nHONEY FOR ENDURANCE"),
      slide("b", "GOLD", "GOLD\nHONEY FOR ENERGY AND FOCUS"),
      slide("c", "CREATINE", "CREATINE\nHONEY FOR STRENGTH"),
      slide("d", "RED BURN off", "RED BURN\nHONEY FOR DISTANCE"),
      slide("e", "GOLD off", "GOLD\nHONEY FOR THE WORK"),
      slide("f", "CREATINE off", "CREATINE\nCREATINE NO SCOOP"),
      slide("g", "GOLD short", "GOLD\nENERGY AND FOCUS"),
    ]);
    const log = await syncProductNames();
    const { slides, version } = rec();
    expect(slides.map((s) => s.headline)).toEqual([
      "RED BURN\nENDURANCE HONEY", "GOLD\nENERGY HONEY", "CREATINE\nSTRENGTH HONEY",
      "RED BURN\nENDURANCE HONEY", "GOLD\nENERGY HONEY", "CREATINE\nSTRENGTH HONEY", "GOLD\nENERGY HONEY",
    ]);
    expect(slides.every((s) => s.text === "my own line" && s.buttonLabel.startsWith("SHOP "))).toBe(true); // nothing else is touched
    expect(version).toBe(6); // a form opened before is refused as stale
    expect(log).toHaveLength(7);
    expect(log[0]).toBe('slide "RED BURN": headline line 2 "HONEY FOR ENDURANCE" -> "ENDURANCE HONEY"');
    expect((sql().prepare("SELECT COUNT(*) n FROM audit_log WHERE action = 'product_names_migrate'").get() as { n: number }).n).toBe(1);
  });

  it("leaves everything the admin edited alone: own wording, a different product name on line 1, one-line headlines, other punctuation", async () => {
    save([
      slide("a", "A", "RED BURN\nBUILT FOR THE LONG PUSH"), // own wording
      slide("b", "B", "GOLD\nhoney for energy and focus"), // not the exact default (case): the admin typed it
      slide("c", "C", "FUEL THE GRIND\nHONEY FOR STRENGTH"), // line 1 is not a product name
      slide("d", "D", "CREATINE"), // one line
      slide("e", "E", "GOLD\nHONEY FOR ENERGY AND FOCUS\nEXTRA"), // three lines
    ]);
    expect(await syncProductNames()).toEqual([]);
    const { slides, version } = rec();
    expect(slides.map((s) => s.headline)).toEqual(["RED BURN\nBUILT FOR THE LONG PUSH", "GOLD\nhoney for energy and focus", "FUEL THE GRIND\nHONEY FOR STRENGTH", "CREATINE", "GOLD\nHONEY FOR ENERGY AND FOCUS\nEXTRA"]);
    expect(version).toBe(5); // untouched, so the version did not move
  });

  it("an SEO title that still equals the old default is replaced; an edited one is not; the stored descriptor is never touched", async () => {
    sql().prepare("UPDATE products SET seo_title = 'RED BURN | HONEY FOR ENDURANCE' WHERE slug = 'red-burn'").run();
    sql().prepare("UPDATE products SET seo_title = 'GOLD, my own title' WHERE slug = 'gold'").run();
    const before = sql().prepare("SELECT slug, descriptor FROM products ORDER BY slug").all();
    const log = await syncProductNames();
    expect(log).toEqual(['red-burn: SEO title "RED BURN | HONEY FOR ENDURANCE" -> "RED BURN | ENDURANCE HONEY"']);
    expect((sql().prepare("SELECT seo_title FROM products WHERE slug = 'red-burn'").get() as { seo_title: string }).seo_title).toBe("RED BURN | ENDURANCE HONEY");
    expect((sql().prepare("SELECT seo_title FROM products WHERE slug = 'gold'").get() as { seo_title: string }).seo_title).toBe("GOLD, my own title");
    expect(sql().prepare("SELECT slug, descriptor FROM products ORDER BY slug").all()).toEqual(before);
    expect(S).toBeTruthy();
  });

  it("runs once: the second start changes nothing, and with no saved slideshow it only records that it ran", async () => {
    save([slide("a", "RED BURN", "RED BURN\nHONEY FOR ENDURANCE")]);
    expect((await syncProductNames()).length).toBe(1);
    const v = rec().version;
    sql().prepare("UPDATE pages_content SET value = ? WHERE key = 'hero_slides'").run(JSON.stringify({ settings: {}, slides: [slide("a", "RED BURN", "RED BURN\nHONEY FOR ENDURANCE")] }));
    expect(await syncProductNames()).toEqual([]); // already done: an old headline typed later is the admin's
    expect(rec().version).toBe(v);
    sql().prepare("DELETE FROM pages_content").run();
    sql().prepare("DELETE FROM settings WHERE key = 'config_sync_names'").run();
    expect(await syncProductNames()).toEqual([]);
    expect(sql().prepare("SELECT 1 FROM pages_content WHERE key = 'hero_slides'").get()).toBeUndefined(); // nothing is written for the defaults
  });
});
