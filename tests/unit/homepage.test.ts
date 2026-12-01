import { describe, expect, it } from "vitest";
import { enabledSections, HOME_SECTIONS, type HomeSection } from "../../config/homepage";

describe("config/homepage.ts", () => {
  it("lists the sections in the agreed order, each once, social proof disabled by default", () => {
    expect(HOME_SECTIONS.map((s) => s.id)).toEqual(["hero", "ticker", "lineup", "blocks", "ingredients", "when-to-use", "honey", "compare", "expert", "reviews", "athletes", "gallery", "trusted", "founder", "faq", "closing"]);
    expect(new Set(HOME_SECTIONS.map((s) => s.id)).size).toBe(HOME_SECTIONS.length);
    const proof = ["expert", "reviews", "athletes", "gallery", "trusted", "founder"];
    expect(HOME_SECTIONS.filter((s) => proof.includes(s.id)).every((s) => !s.enabled), "social proof ships disabled").toBe(true);
    const off = ["ingredients", "when-to-use", "closing"]; // switched off (components kept)
    expect(HOME_SECTIONS.filter((s) => off.includes(s.id)).every((s) => !s.enabled)).toBe(true);
    expect(HOME_SECTIONS.filter((s) => !proof.includes(s.id) && !off.includes(s.id)).every((s) => s.enabled)).toBe(true);
    expect(enabledSections()).toEqual(["hero", "ticker", "lineup", "blocks", "honey", "compare", "faq"]);
  });

  it("reordering or disabling a section needs no component change", () => {
    const list: HomeSection[] = [
      { id: "faq", enabled: true },
      { id: "hero", enabled: true },
      { id: "compare", enabled: false },
    ];
    expect(enabledSections(list)).toEqual(["faq", "hero"]);
  });
});
