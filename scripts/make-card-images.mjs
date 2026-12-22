// The default "studio" card images. Run: node scripts/make-card-images.mjs && npm run images
// One 4:5 picture per flavour, built from the straight carton front: the same framing, carton height, baseline, light and shadow for all three, so the
// lineup cards are a matched set. Output: assets-src/<slug>/<slug>-card.webp (the pipeline then makes the web sizes). Nothing is rotated or cropped.
import sharp from "sharp";

const W = 1080;
const H = 1350;
const CARTON_H = 940; // identical for every flavour
const BASELINE = 1180; // where the carton stands, identical for every flavour
const FLOOR = 1085; // the horizon of the studio floor
const TINTS = { "red-burn": ["#B8143E", 0.62], gold: ["#C98A00", 0.5], creatine: ["#2F7FD1", 0.55] };

const svg = (body) => Buffer.from(`<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">${body}</svg>`);

for (const [slug, [tint, strength]] of Object.entries(TINTS)) {
  const carton = await sharp(`assets-src/${slug}/${slug}-carton-front.webp`).resize({ height: CARTON_H }).png().toBuffer();
  const { width: cw } = await sharp(carton).metadata();
  const left = Math.round((W - cw) / 2);
  const top = BASELINE - CARTON_H;

  const backdrop = svg(`<defs>
    <radialGradient id="glow" cx="0.5" cy="0.46" r="0.62">
      <stop offset="0" stop-color="${tint}" stop-opacity="${strength}"/><stop offset="0.55" stop-color="${tint}" stop-opacity="${strength * 0.34}"/><stop offset="1" stop-color="${tint}" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="floor" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#0d0c0b" stop-opacity="0.35"/><stop offset="1" stop-color="#0d0c0b" stop-opacity="0.92"/>
    </linearGradient>
    <radialGradient id="pool" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="${tint}" stop-opacity="${strength * 0.6}"/><stop offset="1" stop-color="${tint}" stop-opacity="0"/>
    </radialGradient>
    <filter id="soft" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="14"/></filter>
  </defs>
  <rect width="${W}" height="${H}" fill="#151312"/>
  <rect width="${W}" height="${H}" fill="url(#glow)"/>
  <rect y="${FLOOR}" width="${W}" height="${H - FLOOR}" fill="url(#floor)"/>
  <ellipse cx="${W / 2}" cy="${BASELINE}" rx="${W * 0.5}" ry="120" fill="url(#pool)"/>
  <ellipse cx="${W / 2}" cy="${BASELINE + 6}" rx="${cw * 0.62}" ry="30" fill="#000" opacity="0.72" filter="url(#soft)"/>
  <ellipse cx="${W / 2}" cy="${BASELINE}" rx="${cw * 0.5}" ry="9" fill="#000" opacity="0.85"/>`);

  // a faint reflection on the floor, fading out quickly
  const refH = 130;
  const fade = Buffer.from(`<svg width="${cw}" height="${refH}" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0.2"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs><rect width="${cw}" height="${refH}" fill="url(#f)"/></svg>`);
  const flipped = await sharp(carton).flip().png().toBuffer();
  const reflection = await sharp(flipped).extract({ left: 0, top: 0, width: cw, height: refH }).ensureAlpha().composite([{ input: fade, blend: "dest-in" }]).png().toBuffer();

  const base = await sharp(backdrop).png().toBuffer();
  await sharp(base)
    .composite([
      { input: reflection, left, top: BASELINE + 2 },
      { input: carton, left, top },
    ])
    .flatten({ background: "#151312" })
    .webp({ quality: 92, smartSubsample: true })
    .toFile(`assets-src/${slug}/${slug}-card.webp`);
  console.log("card", slug, cw, "x", CARTON_H);
}
