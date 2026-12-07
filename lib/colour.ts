/** "rgba(r, g, b, a)" as an opaque colour (a flavour glow as the flavour colour). */
export const solid = (rgba: string) => rgba.replace(/rgba\(([^)]+),\s*[\d.]+\)/, "rgb($1)");

export const INK_DARK = "#23201C";
export const INK_LIGHT = "#F2EFE8";

const luminance = (rgb: string) => {
  const m = rgb.match(/(\d+)\D+(\d+)\D+(\d+)/);
  if (!m) return 0;
  const [r, g, b] = [Number(m[1]), Number(m[2]), Number(m[3])].map((v) => {
    const x = v / 255;
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** Dark text on a light flavour colour (gold, blue), off-white on a dark one (crimson): at least WCAG AA (4.5:1) for the three flavours. */
export const inkFor = (rgb: string) => (luminance(rgb) > 0.3 ? INK_DARK : INK_LIGHT);

/** WCAG contrast ratio of two colours given as "rgb(r, g, b)" or "#rrggbb" (used by the tests). */
export function contrast(a: string, b: string): number {
  const rgb = (c: string) => (c.startsWith("#") ? `rgb(${parseInt(c.slice(1, 3), 16)}, ${parseInt(c.slice(3, 5), 16)}, ${parseInt(c.slice(5, 7), 16)})` : c);
  const [l1, l2] = [luminance(rgb(a)), luminance(rgb(b))].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}
