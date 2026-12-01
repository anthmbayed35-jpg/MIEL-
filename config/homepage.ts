/**
 * THE HOME PAGE, as an ordered list of sections. Reorder the list or set enabled: false to move or hide a section: no component changes.
 * A section that has no real content (no approved reviews or photos, no expert quote, no athlete videos, no founder entry, no confirmed
 * ingredient cards, no approved copy) is hidden automatically by app/(store)/page.tsx, whatever its flag says: it is never rendered empty
 * and never filled with placeholders. NEVER add fake ratings, sales counts, press logos, testimonials, athlete names or customer photos.
 *
 * Anchors on the page: #shop (lineup), #compare, #faq. The announcement strip and the floating header come from the store layout.
 *
 * SWITCHED OFF (components kept in components/HomeSections.tsx so they can come back): `ingredients` (WHAT GOES IN), `when-to-use` (the photo, the
 * four moment cards and #moments) and `closing` (the FUEL THE GRIND band). The page ends with the FAQ, then the footer.
 */
export type HomeSectionId =
  | "hero"
  | "ticker"
  | "lineup"
  | "blocks"
  | "ingredients"
  | "when-to-use"
  | "honey"
  | "compare"
  | "expert"
  | "reviews"
  | "athletes"
  | "gallery"
  | "trusted"
  | "founder"
  | "faq"
  | "closing";

export type HomeSection = { id: HomeSectionId; enabled: boolean };

export const HOME_SECTIONS: HomeSection[] = [
  { id: "hero", enabled: true },
  { id: "ticker", enabled: true },
  { id: "lineup", enabled: true },
  { id: "blocks", enabled: true },
  { id: "ingredients", enabled: false },
  { id: "when-to-use", enabled: false },
  { id: "honey", enabled: true },
  { id: "compare", enabled: true },
  // social proof: built, wired and SHIPPED DISABLED. They also stay hidden until real entries exist, so enabling one with no entries shows nothing.
  { id: "expert", enabled: false },
  { id: "reviews", enabled: false },
  { id: "athletes", enabled: false },
  { id: "gallery", enabled: false },
  { id: "trusted", enabled: false },
  { id: "founder", enabled: false },
  { id: "faq", enabled: true },
  { id: "closing", enabled: false },
];

/** The section ids in render order (enabled ones only). */
export const enabledSections = (list: HomeSection[] = HOME_SECTIONS): HomeSectionId[] => list.filter((s) => s.enabled).map((s) => s.id);
