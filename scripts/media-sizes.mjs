// Makes the smaller copies of the hero poster that phones and tablets download (the 1920 px original is the slot in config/media.ts).
// Run after replacing public/media/hero/hero-poster.webp:  npm run media:sizes
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const dir = path.join(process.cwd(), "public", "media", "hero");
const src = path.join(dir, "hero-poster.webp");
if (!fs.existsSync(src)) {
  console.log("media:sizes: no public/media/hero/hero-poster.webp, nothing to do");
  process.exit(0);
}
for (const w of [640, 1024]) {
  const out = path.join(dir, `hero-poster-${w}.webp`);
  const buf = await sharp(src).resize({ width: w }).webp({ quality: 72, effort: 6 }).toBuffer();
  fs.writeFileSync(out, buf);
  console.log(`hero-poster-${w}.webp ${(buf.length / 1000).toFixed(0)} KB`);
}

// The lineup group scene (collection banner): 768 and 1280 px wide copies next to the 1920 px file.
{
  const g = path.join(process.cwd(), "public", "media", "products", "lineup-group-16x9.webp");
  if (fs.existsSync(g)) {
    for (const w of [768, 1280]) fs.writeFileSync(g.replace(".webp", `-${w}.webp`), await sharp(g).resize({ width: w }).webp({ quality: 72, effort: 6 }).toBuffer());
    console.log("group scene sizes done");
  }
}

// Smaller copies of the lifestyle images (hero slideshow backgrounds): 4:5 at 480 and 768 px wide, 16:9 at 768 and 1280 px wide.
for (const sub of ["lifestyle", "slides"]) {
  const life = path.join(process.cwd(), "public", "media", sub);
  if (!fs.existsSync(life)) continue;
  for (const f of fs.readdirSync(life)) {
    const m = f.match(/^([a-z-]+(?:-\d)?)-(4x5|16x9)\.webp$/);
    if (!m) continue;
    for (const w of m[2] === "4x5" ? [480, 768] : [768, 1280]) {
      const out = path.join(life, `${m[1]}-${m[2]}-${w}.webp`);
      const buf = await sharp(path.join(life, f)).resize({ width: w }).webp({ quality: 72, effort: 6 }).toBuffer();
      fs.writeFileSync(out, buf);
    }
  }
  console.log(sub + " sizes done");
}
