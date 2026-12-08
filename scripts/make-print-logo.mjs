// Derives the dark version of the wordmark for the white printed documents (invoice, packing slip) from public/brand/miel-full.png.
// The original is never touched. Letters become black; the lime plus stays lime with a thin black outline so it also reads on a black-and-white printer.
// Output: public/brand/miel-full-print.png (same size, transparent). Run: node scripts/make-print-logo.mjs
import sharp from "sharp";

const src = "public/brand/miel-full.png";
const { data, info } = await sharp(src).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const { width: w, height: h } = info;
const letters = Buffer.alloc(w * h * 4);
const plus = Buffer.alloc(w * h * 4);
const mask = Buffer.alloc(w * h); // plus pixels, for the outline
for (let i = 0; i < w * h; i++) {
  const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2], a = data[i * 4 + 3];
  const lime = g > 200 && b < 170 && r > 150 && r - b > 60; // acid green-yellow
  if (lime) {
    plus.set([r, g, b, a], i * 4);
    mask[i] = a;
  } else {
    letters.set([0, 0, 0, a], i * 4);
  }
}
// dilate the plus mask by ~4px for the outline
const outlineA = await sharp(mask, { raw: { width: w, height: h, channels: 1 } }).blur(3).threshold(10).raw().toBuffer();
const outline = Buffer.alloc(w * h * 4);
for (let i = 0; i < w * h; i++) outline.set([0, 0, 0, outlineA[i]], i * 4);
const raw = (buf) => ({ raw: { width: w, height: h, channels: 4 } , input: buf });
const out = await sharp(letters, { raw: { width: w, height: h, channels: 4 } })
  .composite([{ input: outline, raw: { width: w, height: h, channels: 4 } }, { input: plus, raw: { width: w, height: h, channels: 4 } }])
  .png({ compressionLevel: 9 })
  .toBuffer();
await sharp(out).toFile("public/brand/miel-full-print.png");
console.log("written public/brand/miel-full-print.png", w, "x", h);
