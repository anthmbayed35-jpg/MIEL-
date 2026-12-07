import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", async () => (await import("../support/mocks")).navigationMock);
vi.mock("next/headers", async () => (await import("../support/mocks")).headersMock);
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

import { getEngine } from "../../lib/db/core";
import { products as configProducts } from "@/config/products";
import { syncValueLabels } from "@/lib/seed";
import { resetState } from "../support/state";
import { seedStore } from "../support/seed";

const sql = () => getEngine().sqlite;
const row = (slug: string) => {
  const r = sql().prepare("SELECT chips, facts FROM products WHERE slug = ?").get(slug) as { chips: string; facts: string };
  return { chips: JSON.parse(r.chips) as string[], facts: JSON.parse(r.facts) as { label: string; value: string | null }[] };
};
const set = (slug: string, chips: string[], facts: unknown[]) => sql().prepare("UPDATE products SET chips = ?, facts = ? WHERE slug = ?").run(JSON.stringify(chips), JSON.stringify(facts), slug);
const cfg = (slug: string) => configProducts.find((p) => p.slug === slug)!;

beforeEach(async () => {
  resetState();
  await seedStore();
  sql().prepare("DELETE FROM settings WHERE key LIKE 'config_sync%'").run();
});

describe("the chips and fact values are stored in sentence case on the live database", () => {
  it("replaces the old capitals where they are still the seeded values, and says exactly what it changed", async () => {
    set("red-burn", ["12 SACHETS", "22G EACH", "STIM-FREE"], [{ label: "Flavor", value: "BEETROOT" }, { label: "Sachet size", value: "22G" }, { label: "Carbs per sachet", value: "17G" }, { label: "Caffeine", value: "STIM-FREE" }, { label: "Energy", value: null }]);
    set("gold", ["12 SACHETS", "~21G EACH", "150MG CAFFEINE"], [{ label: "Flavor", value: "VANILLA" }, { label: "Sachet size", value: "~21G" }, { label: "Caffeine per sachet", value: "150MG" }]);
    const log = await syncValueLabels();
    expect(row("red-burn").chips).toEqual(["12 sachets", "22 g each", "Stim-free"]);
    expect(row("red-burn").facts).toEqual([{ label: "Flavor", value: "Beetroot" }, { label: "Sachet size", value: "22 g" }, { label: "Carbs per sachet", value: "17 g" }, { label: "Caffeine", value: "Stim-free" }, { label: "Energy", value: null }]);
    expect(row("gold").chips).toEqual(["12 sachets", "~21 g each", "150 mg caffeine"]);
    expect(row("gold").facts.map((f) => f.value)).toEqual(["Vanilla", "~21 g", "150 mg"]);
    expect(log.join("\n")).toMatch(/red-burn: chips "12 SACHETS \/ 22G EACH \/ STIM-FREE" -> "12 sachets \/ 22 g each \/ Stim-free"/);
    expect(log.join("\n")).toMatch(/gold: facts Flavor "VANILLA" -> "Vanilla"/);
    expect((sql().prepare("SELECT COUNT(*) n FROM audit_log WHERE action = 'value_labels_migrate'").get() as { n: number }).n).toBe(1);
  });

  it("leaves edited chips and values alone, and a product whose values are already sentence case", async () => {
    set("red-burn", ["12 sachets of honey", "22G EACH", "STIM-FREE"], [{ label: "Flavor", value: "Beetroot and sea salt" }, { label: "Sachet size", value: "About 22 g" }]);
    set("creatine", cfg("creatine").chips, cfg("creatine").facts);
    const log = await syncValueLabels();
    expect(row("red-burn").chips).toEqual(["12 sachets of honey", "22G EACH", "STIM-FREE"]); // edited: not the exact old array
    expect(row("red-burn").facts.map((f) => f.value)).toEqual(["Beetroot and sea salt", "About 22 g"]);
    expect(log.filter((l) => l.startsWith("creatine"))).toEqual([]);
  });

  it("runs once: a capital value typed later is the admin's and stays", async () => {
    set("gold", ["12 SACHETS", "~21G EACH", "150MG CAFFEINE"], [{ label: "Flavor", value: "VANILLA" }]);
    expect((await syncValueLabels()).length).toBe(2);
    set("gold", ["12 SACHETS", "~21G EACH", "150MG CAFFEINE"], [{ label: "Flavor", value: "VANILLA" }]);
    expect(await syncValueLabels()).toEqual([]);
    expect(row("gold").facts[0].value).toBe("VANILLA");
  });
});
