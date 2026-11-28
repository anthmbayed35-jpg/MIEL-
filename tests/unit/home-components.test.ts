import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AthletesSection, ExpertSection, FounderSection, GallerySection, ReviewsSection, TrustedSection } from "../../components/SocialProof";
import { BuildBox } from "../../components/BuildBox";
import { CartProvider } from "../../components/CartProvider";
import { approvedProof, SOCIAL_PROOF } from "../../config/social-proof";
import { products } from "../../config/products";

const html = (el: React.ReactElement) => renderToStaticMarkup(createElement(CartProvider, { products: [], zones: [] } as never, el));

describe("social proof: hidden until real", () => {
  it("ships with nothing: every list is empty, so every section renders nothing", () => {
    expect(SOCIAL_PROOF).toEqual({ expert: null, athletes: [], trustedBy: [], founder: null });
    const p = approvedProof();
    expect(html(createElement(ExpertSection, { expert: p.expert }))).toBe("");
    expect(html(createElement(ReviewsSection, { reviews: [] }))).toBe("");
    expect(html(createElement(AthletesSection, { athletes: p.athletes }))).toBe("");
    expect(html(createElement(GallerySection, { gallery: [] }))).toBe("");
    expect(html(createElement(TrustedSection, { items: p.trustedBy }))).toBe("");
    expect(html(createElement(FounderSection, { founder: p.founder }))).toBe("");
  });

  it("an entry that is not approved, or is incomplete, is not shown", () => {
    const p = approvedProof({
      expert: { quote: "q", name: "N", role: "R", approved: false },
      athletes: [{ id: "a", name: "A", video: "/media/proof/a.mp4", poster: "/media/proof/a.webp", approved: false }, { id: "b", name: "B", video: "", poster: "/x.webp", approved: true }],
      trustedBy: [{ id: "t", name: "Gym", approved: false }],
      founder: { name: "F", text: "", approved: true },
    });
    expect(p).toEqual({ expert: null, athletes: [], trustedBy: [], founder: null });
  });

  it("real, approved entries render (these samples exist only in this test)", () => {
    const p = approvedProof({
      expert: { quote: "A real quote.", name: "Dr Sample", role: "Coach", approved: true },
      athletes: [{ id: "a", name: "Athlete Sample", video: "/media/proof/a.mp4", poster: "/media/proof/a.webp", approved: true }],
      trustedBy: [{ id: "t", name: "Gym Sample", approved: true }],
      founder: { name: "Sample", text: "Why I started.", approved: true },
    });
    expect(html(createElement(ExpertSection, { expert: p.expert }))).toContain("A real quote.");
    expect(html(createElement(AthletesSection, { athletes: p.athletes }))).toContain("Athlete Sample");
    expect(html(createElement(TrustedSection, { items: p.trustedBy }))).toContain("Gym Sample");
    expect(html(createElement(FounderSection, { founder: p.founder }))).toMatch(/HI, I(&#x27;|')M/);
    const r = html(createElement(ReviewsSection, { reviews: [{ id: "1", name: "Real", text: "Words.", rating: 0, approved: true }] }));
    expect(r).toContain("Words.");
    expect(r).not.toContain("★"); // no stars without a rating the customer gave
  });
});

describe("BUILD YOUR BOX", () => {
  it("lists every flavour with a live total and no discount", () => {
    const single = products.filter((p) => p.kind !== "bundle").map((p) => ({ ...p, soldOut: false }));
    const out = html(createElement(BuildBox, { products: single }));
    expect(out).toContain("BUILD YOUR BOX");
    for (const p of single) expect(out).toContain(p.name);
    expect(out).toContain("$0"); // nothing picked yet
    expect(out).not.toMatch(/discount|save|% off/i);
  });
});
