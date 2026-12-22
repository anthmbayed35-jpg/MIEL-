/** The animation level (Admin > Settings > Animations), shared by the server and the browser. */
export const MOTION_LEVELS = ["full", "subtle", "off"] as const;
export type MotionLevel = (typeof MOTION_LEVELS)[number];

export const isMotionLevel = (v: unknown): v is MotionLevel => MOTION_LEVELS.includes(v as MotionLevel);

/**
 * How much may move RIGHT NOW in this browser: the level on <html data-anim> (set by the store layout), lowered to "off" under
 * prefers-reduced-motion. "off" also when there is no attribute (admin previews, pages outside the store): nothing moves unless it was asked to.
 */
export function liveMotion(): MotionLevel {
  if (typeof window === "undefined") return "off";
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return "off";
  const v = document.documentElement.getAttribute("data-anim");
  return isMotionLevel(v) ? v : "off";
}
