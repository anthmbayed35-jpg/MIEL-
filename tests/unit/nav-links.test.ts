import { describe, expect, it } from "vitest";
import { copyFor } from "../../config/copy";
import { defaultNavLinks, footerCompanyLinks, menuLinks, sanitizeNavLinks, validateNavLinks } from "../../config/nav-links";

describe("menu and footer links", () => {
  const defaults = defaultNavLinks(copyFor(true).nav);
  it("defaults: SHOP THE LINEUP, FAQ, BECOME AN AMBASSADOR (/ambassadors) in the menu and in the footer's Company column", () => {
    expect(menuLinks(defaults).map((l) => [l.label, l.href])).toEqual([["SHOP THE LINEUP", "/collections/the-lineup"], ["FAQ", "/#faq"], ["BECOME AN AMBASSADOR", "/ambassadors"]]);
    expect(footerCompanyLinks(defaults).map((l) => l.label)).toEqual(["BECOME AN AMBASSADOR"]);
    expect(validateNavLinks(defaults)).toEqual([]);
  });
  it("hidden links leave the menu and the footer; a menu-only link stays out of the footer", () => {
    const l = sanitizeNavLinks([{ id: "a", label: "A", href: "/a", enabled: false, menu: true, footer: true }, { id: "b", label: "B", href: "/b", menu: true, footer: false }]);
    expect(menuLinks(l).map((x) => x.id)).toEqual(["b"]);
    expect(footerCompanyLinks(l)).toEqual([]);
  });
  it("sanitize cuts lengths, drops unknown fields and makes ids unique", () => {
    const l = sanitizeNavLinks([{ id: "x", label: "L".repeat(100), href: "/x", evil: 1 }, { id: "x", label: "Y", href: "/y" }]);
    expect(l[0].label).toHaveLength(40);
    expect(l[1].id).not.toBe("x");
    expect(Object.keys(l[0]).sort()).toEqual(["enabled", "footer", "href", "id", "label", "menu"]);
  });
});
