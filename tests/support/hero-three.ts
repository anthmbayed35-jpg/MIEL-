import { test } from "@playwright/test";
import { defaultSlides, DEFAULT_SETTINGS } from "../../config/hero-slides";
import { products } from "../../config/products";
import { exec } from "./e2e-db";

/**
 * The home page shows one picture slide by default. Specs that check the built-from-parts slideshow (headlines, cartons, controls) save the three
 * product slides as an admin would, for the length of the file.
 */
export function threeSlides() {
  const slides = defaultSlides(products).map((s) => {
    const slug = s.id.replace("default-", "");
    return { ...s, bg: `/media/slides/slide-${slug}-16x9.webp`, bgPhone: `/media/slides/slide-${slug}-4x5.webp` };
  });
  return JSON.stringify({ settings: DEFAULT_SETTINGS, slides });
}
export function saveThreeSlides() {
  exec("DELETE FROM pages_content WHERE key = 'hero_slides'");
  exec("INSERT INTO pages_content (key, value, version, updated_at) VALUES ('hero_slides', ?, 1, ?)", threeSlides(), new Date().toISOString());
}
export function withThreeSlides() {
  test.beforeAll(saveThreeSlides);
  test.afterAll(() => exec("DELETE FROM pages_content WHERE key = 'hero_slides'"));
}
