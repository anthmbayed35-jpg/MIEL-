import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", async () => (await import("../support/mocks")).navigationMock);
vi.mock("next/headers", async () => (await import("../support/mocks")).headersMock);
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

import { getEngine } from "../../lib/db/core";
import { currentVersion, STALE_MESSAGE } from "@/lib/versioned";
import { saveHeroSlides } from "@/app/admin/(app)/storefront/hero/actions";
import { blankSlide, DEFAULT_SETTINGS, MAX_SLIDES, type Slide } from "@/config/hero-slides";
import { h, ID, resetState } from "../support/state";
import { seedStore } from "../support/seed";

const sql = () => getEngine().sqlite;
const slide = (o: Partial<Slide> = {}): Slide => blankSlide({ name: "A", enabled: true, headline: "GOLD\nENERGY AND FOCUS", buttonLabel: "SHOP GOLD", buttonHref: "/products/gold", product: "/images/products/gold/gold-pouch-hero", productKind: "photo", ...o });
const form = (slides: Slide[], version = currentVersion("pages_content", "hero_slides"), settings = DEFAULT_SETTINGS) => {
  const fd = new FormData();
  fd.set("payload", JSON.stringify({ settings, slides }));
  fd.set("version", String(version));
  return fd;
};
const saved = () => JSON.parse((sql().prepare("SELECT value FROM pages_content WHERE key = 'hero_slides'").get() as { value: string }).value);

beforeEach(async () => {
  resetState();
  await seedStore();
  sql().prepare("DELETE FROM pages_content").run();
  h.user = { id: ID.owner, email: "owner@t.test" };
});

describe("hero slideshow editor: save", () => {
  it("creates, reorders, disables and deletes slides, auditing each save", async () => {
    const a = slide({ id: "slide-a", name: "A" });
    const b = slide({ id: "slide-b", name: "B", headline: "CREATINE\nHONEY FOR STRENGTH", buttonLabel: "SHOP CREATINE", buttonHref: "/products/creatine" });
    expect(((await saveHeroSlides(null, form([a, b]))) as { ok?: string }).ok).toBeTruthy();
    expect(saved().slides.map((s: Slide) => s.id)).toEqual(["slide-a", "slide-b"]);
    await saveHeroSlides(null, form([b, a])); // reorder
    expect(saved().slides.map((s: Slide) => s.id)).toEqual(["slide-b", "slide-a"]);
    await saveHeroSlides(null, form([b, { ...a, enabled: false }])); // disable
    expect(saved().slides[1].enabled).toBe(false);
    await saveHeroSlides(null, form([b])); // delete
    expect(saved().slides).toHaveLength(1);
    const audits = sql().prepare("SELECT COUNT(*) c FROM audit_log WHERE action = 'hero_slides_update'").get() as { c: number };
    expect(audits.c).toBe(4);
    expect(currentVersion("pages_content", "hero_slides")).toBe(4);
  });

  it("refuses an enabled slide without a headline or button, a bad link and more than six slides", async () => {
    expect(((await saveHeroSlides(null, form([slide({ headline: "" })]))) as { error?: string }).error).toMatch(/needs a headline/);
    expect(((await saveHeroSlides(null, form([slide({ buttonLabel: "" })]))) as { error?: string }).error).toMatch(/button label/);
    expect(((await saveHeroSlides(null, form([slide({ buttonHref: "javascript:alert(1)" })]))) as { error?: string }).error).toMatch(/link/);
    const many = Array.from({ length: MAX_SLIDES + 1 }, (_, i) => slide({ id: `slide-${i}` }));
    expect(((await saveHeroSlides(null, form(many))) as { error?: string }).error).toMatch(/At most/);
    expect(sql().prepare("SELECT COUNT(*) c FROM pages_content WHERE key = 'hero_slides'").get()).toEqual({ c: 0 });
  });

  it("blocks medical-claim, offer and scarcity wording, but allows the name RED BURN", async () => {
    for (const bad of ["BOOST YOUR RUN", "BURN FAT FAST", "LIMITED OFFER", "10% off today"]) {
      const r = (await saveHeroSlides(null, form([slide({ headline: `X\n${bad}` })]))) as { error?: string };
      expect(r.error, bad).toMatch(/not allowed/);
    }
    expect(((await saveHeroSlides(null, form([slide({ headline: "RED BURN\nHONEY FOR ENDURANCE", buttonLabel: "SHOP RED BURN" })]))) as { ok?: string }).ok).toBeTruthy();
  });

  it("a stale save is refused and changes nothing", async () => {
    await saveHeroSlides(null, form([slide({ name: "first" })], 0));
    const r = (await saveHeroSlides(null, form([slide({ name: "second" })], 0))) as { error?: string };
    expect(r.error).toBe(STALE_MESSAGE);
    expect(saved().slides[0].name).toBe("first");
  });

  it("staff cannot save (403)", async () => {
    h.user = { id: ID.staff, email: "staff@t.test" };
    await expect(saveHeroSlides(null, form([slide()]))).rejects.toThrow("HTTP_403");
  });
});
