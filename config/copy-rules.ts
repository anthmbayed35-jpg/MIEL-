/**
 * The hard limits on storefront wording, shared by the copy test (tests/unit/copy.test.ts keeps its own copy of the same lists) and by the
 * admin editors that let a person type storefront text (the hero slideshow). Pure, no imports.
 * RED BURN is the product name, so the word "burn" inside it is allowed.
 */
export const BANNED = /\b(burn\w*|fat loss|lose weight|weight loss|muscle gain|cure[sd]?|curing|treat\w*|prevent\w*|guarantee\w*|boost\w*|transform\w*)\b/i;
export const SCARCITY = /\b(left|limited|hurry|last chance|countdown|only \d+|selling fast|sold out|offer|% off|discount)\b/i;

/** The first forbidden or scarcity word in `text`, or null when it is clean. */
export function forbiddenWord(text: string): string | null {
  const clean = text.replace(/RED BURN/gi, "RED");
  const m = BANNED.exec(clean) ?? SCARCITY.exec(clean);
  return m ? m[0] : null;
}
