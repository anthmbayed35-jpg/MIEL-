import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", async () => (await import("../support/mocks")).navigationMock);
vi.mock("next/headers", async () => (await import("../support/mocks")).headersMock);
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

import fs from "node:fs";
import path from "node:path";
import { getEngine } from "../../lib/db/core";
import { syncHeroMain } from "@/lib/seed";
import { storefrontSlides } from "@/lib/hero-slides";
import { blankSlide, mainSlide, sanitizeRecord, validateRecord, DEFAULT_SETTINGS, MAIN_SLIDE_ID, type Slide } from "@/config/hero-slides";
import { products } from "@/config/products";
import { resetState } from "../support/state";
import { seedStore } from "../support/seed";

const sql = () => getEngine().sqlite;
const record = () => {
  const r = sql().prepare("SELECT value, version FROM pages_content WHERE key = 'hero_slides'").get() as { value: string; version: number } | undefined;
  return r ? { ...(JSON.parse(r.value) as { slides: Slide[] }), version: r.version } : null;
};
const save = (slides: Slide[]) => {
  sql().prepare("DELETE FROM pages_content WHERE key = 'hero_slides'").run();
  sql().prepare("INSERT INTO pages_content (key, value, version, updated_at) VALUES ('hero_slides', ?, 3, ?)").run(JSON.stringify({ settings: DEFAULT_SETTINGS, slides }), new Date().toISOString());
};
const old = (id: string) => blankSlide({ id, name: id, enabled: true, headline: "GOLD\nENERGY HONEY", buttonLabel: "SHOP", product: "/images/products/gold/gold-carton-angle" });

beforeEach(async () => {
  resetState();
  await seedStore();
  sql().prepare("DELETE FROM pages_content").run();
  sql().prepare("DELETE FROM settings WHERE key = 'config_sync_hero_main'").run();
});

describe("the single hero picture", () => {
  it("is the only slide a store that never saved shows, and nothing is written for it", async () => {
    const shown = storefrontSlides(null, products).slides;
    expect(shown.map((s) => s.id)).toEqual([MAIN_SLIDE_ID]);
    expect(shown[0]).toMatchObject({ layout: "picture", buttonLabel: "SHOP THE LINEUP", buttonHref: "/collections/the-lineup" });
    for (const f of [shown[0].bg!, shown[0].bgPhone!]) expect(fs.existsSync(path.join(process.cwd(), "public", f)), f).toBe(true);
    expect(await syncHeroMain()).toEqual([]);
    expect(record()).toBeNull();
  });

  it("goes first in a saved slideshow once, the old slides are kept switched off, and later edits are never overwritten", async () => {
    save([old("slide-a"), old("slide-b")]);
    expect((await syncHeroMain()).length).toBeGreaterThan(0);
    const after = record()!;
    expect(after.version).toBe(4);
    expect(after.slides.map((s) => [s.id, s.enabled])).toEqual([[MAIN_SLIDE_ID, true], ["slide-a", false], ["slide-b", false]]);
    expect(after.slides[1]).toMatchObject({ headline: "GOLD\nENERGY HONEY", product: "/images/products/gold/gold-carton-angle" });

    // the admin restores an old slide and removes the picture; a later deploy leaves that alone
    save([{ ...old("slide-b"), enabled: true }]);
    expect(await syncHeroMain()).toEqual([]);
    expect(record()!.slides.map((s) => s.id)).toEqual(["slide-b"]);
  });

  it("keeps the picture layout through a save, and an enabled picture slide needs its picture", () => {
    const clean = sanitizeRecord({ slides: [mainSlide(), { ...old("x"), layout: "nonsense" }] });
    expect(clean.slides.map((s) => s.layout)).toEqual(["picture", "composed"]);
    expect(validateRecord(clean)).toEqual([]);
    expect(validateRecord({ settings: DEFAULT_SETTINGS, slides: [{ ...mainSlide(), bg: null, bgPhone: null }] }).join(" ")).toMatch(/needs its picture/);
  });
});
