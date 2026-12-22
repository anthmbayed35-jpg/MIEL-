# Media to supply

Generated from `config/media.ts` (do not edit here; run `UPDATE_MEDIA_DOC=1 npx vitest run tests/unit/media.test.ts`).

## The home hero picture

`hero-main-16x9.webp` (desktop) and `hero-main-4x5.webp` (phones) are the one home hero: finished pictures that contain the headline and the cartons, shown whole and never cropped. Alt text (the default, editable in Admin > Storefront > Hero slideshow):

> RED BURN, GOLD and CREATINE cartons beside the words: Performance honey, fuel the grind. 100% real honey in three flavors.

## Slots

Put the file at that path in the repository (`public/media/...`) and deploy; the page picks it up with no code change. A running server also serves a file added to its `public/media` folder within about 20 seconds (`app/media/[...path]/route.ts`, with Range support for video). A missing file falls back to the existing gallery scenes, so nothing looks broken. Export web-ready files: lifestyle and background images as `.webp`, the loop as H.264 `.mp4` without an audio track.

Lifestyle and background media are decorative (empty alt text); the text on the page carries the meaning. Do not put packaging, prices or text inside these images (the home hero above is the exception). Keep them dark enough for white text.

| File | Pixels | Ratio | Notes |
|---|---|---|---|
| `public/media/hero/hero-main-16x9.webp` | 2688 x 1520 | 16:9 | webp, 2688x1520 (copies at 768, 1280 and 1920 wide); headline in the image, keep the bottom right third under the text empty for the button |
| `public/media/hero/hero-main-4x5.webp` | 1792 x 2240 | 4:5 | webp, 1792x2240 (copies at 480, 768 and 1080 wide); phones; keep the bottom 15% empty for the button |
| `public/media/hero/hero-loop.mp4` | 1280 x 720 | 16:9 | H.264 mp4, 1280x720, 6-8 s, no audio track, under 2.5 MB |
| `public/media/hero/hero-loop.webm` | 1280 x 720 | 16:9 | optional VP9 webm of the same loop, under 2 MB |
| `public/media/hero/hero-poster.webp` | 1920 x 1080 | 16:9 | first frame of the loop, webp, 1920x1080, under 200 KB (dark; text sits on top) |
| `public/media/lifestyle/gold-1-4x5.webp` | 1080 x 1350 | 4:5 | webp, 1080x1350, under 250 KB |
| `public/media/lifestyle/gold-1-16x9.webp` | 1920 x 1080 | 16:9 | webp, 1920x1080, under 300 KB |
| `public/media/lifestyle/gold-2-4x5.webp` | 1080 x 1350 | 4:5 | webp, 1080x1350, under 250 KB |
| `public/media/lifestyle/gold-2-16x9.webp` | 1920 x 1080 | 16:9 | webp, 1920x1080, under 300 KB |
| `public/media/lifestyle/gold-3-4x5.webp` | 1080 x 1350 | 4:5 | webp, 1080x1350, under 250 KB |
| `public/media/lifestyle/gold-3-16x9.webp` | 1920 x 1080 | 16:9 | webp, 1920x1080, under 300 KB |
| `public/media/lifestyle/red-burn-1-4x5.webp` | 1080 x 1350 | 4:5 | webp, 1080x1350, under 250 KB |
| `public/media/lifestyle/red-burn-1-16x9.webp` | 1920 x 1080 | 16:9 | webp, 1920x1080, under 300 KB |
| `public/media/lifestyle/red-burn-2-4x5.webp` | 1080 x 1350 | 4:5 | webp, 1080x1350, under 250 KB |
| `public/media/lifestyle/red-burn-2-16x9.webp` | 1920 x 1080 | 16:9 | webp, 1920x1080, under 300 KB |
| `public/media/lifestyle/red-burn-3-4x5.webp` | 1080 x 1350 | 4:5 | webp, 1080x1350, under 250 KB |
| `public/media/lifestyle/red-burn-3-16x9.webp` | 1920 x 1080 | 16:9 | webp, 1920x1080, under 300 KB |
| `public/media/lifestyle/creatine-1-4x5.webp` | 1080 x 1350 | 4:5 | webp, 1080x1350, under 250 KB |
| `public/media/lifestyle/creatine-1-16x9.webp` | 1920 x 1080 | 16:9 | webp, 1920x1080, under 300 KB |
| `public/media/lifestyle/creatine-2-4x5.webp` | 1080 x 1350 | 4:5 | webp, 1080x1350, under 250 KB |
| `public/media/lifestyle/creatine-2-16x9.webp` | 1920 x 1080 | 16:9 | webp, 1920x1080, under 300 KB |
| `public/media/lifestyle/creatine-3-4x5.webp` | 1080 x 1350 | 4:5 | webp, 1080x1350, under 250 KB |
| `public/media/lifestyle/creatine-3-16x9.webp` | 1920 x 1080 | 16:9 | webp, 1920x1080, under 300 KB |
| `public/media/slides/slide-gold-16x9.webp` | 1920 x 1080 | 16:9 | webp, 1920x1080, under 300 KB |
| `public/media/slides/slide-gold-4x5.webp` | 1080 x 1350 | 4:5 | webp, 1080x1350, under 250 KB (phones) |
| `public/media/slides/slide-red-burn-16x9.webp` | 1920 x 1080 | 16:9 | webp, 1920x1080, under 300 KB |
| `public/media/slides/slide-red-burn-4x5.webp` | 1080 x 1350 | 4:5 | webp, 1080x1350, under 250 KB (phones) |
| `public/media/slides/slide-creatine-16x9.webp` | 1920 x 1080 | 16:9 | webp, 1920x1080, under 300 KB |
| `public/media/slides/slide-creatine-4x5.webp` | 1080 x 1350 | 4:5 | webp, 1080x1350, under 250 KB (phones) |
| `public/media/products/lineup-group-16x9.webp` | 1920 x 1080 | 16:9 | webp, 1920x1080, under 300 KB |
| `public/media/products/lineup-group-og.jpg` | 1200 x 630 | 1.91:1 | jpg, 1200x630, under 250 KB (og:image and twitter:image) |
| `public/media/products/lineup-group-cutout.webp` | 0 x 0 | cut-out | transparent webp, max 2000 px tall, under 300 KB |
| `public/media/cta/closing-cta-16x9.webp` | 1920 x 1080 | 16:9 | webp, 1920x1080, under 300 KB |
| `public/media/cta/closing-cta-4x5.webp` | 1080 x 1350 | 4:5 | webp, 1080x1350, under 250 KB (phones) |

After replacing the hero poster run `npm run media:sizes`: it makes `hero-poster-640.webp` and `hero-poster-1024.webp`, the smaller copies phones and tablets download (the LCP image). They are optional; the 1920 px poster is used when they are missing.

## Social proof media (optional)

Athlete videos, expert and founder photos and "trusted by" logos go in `public/media/proof/` and are named in `config/social-proof.ts`. Those sections are hidden until real, approved entries exist.

Per flavour (`gold`, `red-burn`, `creatine`): three lifestyle images, each in 4:5 (phones, cards) and 16:9 (wide panels). If you supply only one ratio of a pair it is used for both.

## Carton packaging images

The packaging is a 12-sachet carton (portrait box, 90 x 130 x 62 mm) with matte black stick-pack sachets. Product photos go through the pipeline, not the media slots: originals (web-sized `.webp`, cut-outs with a transparent background) in `assets-src/<slug>/`, named `<slug>-carton-front`, `<slug>-carton-angle`, `<slug>-sachets` and `<slug>-gallery-1|2|3`, then `npm run images` (AVIF + WebP at 480/768/1080, cut-outs also 1600, blur placeholders, the 1200x630 share images) and list them in `config/products.ts`. The slideshow backgrounds (`public/media/slides`) and the lineup group scene (`public/media/products`) are media slots, listed above; run `npm run media:sizes` after replacing them. Raw files from the designer go in `media-incoming/` (git-ignored, never committed).

| Image | Size | Notes |
|---|---|---|
| Cut-outs (carton front, carton angle, sachets, group) | max 2000 px tall, under 300 KB | transparent webp; the original PNG only if the webp looks worse |
| Gallery 1, 2, 3 | 1080 x 1350, under 250 KB | 4:5 scenes; gallery-3 is the sachet macro |
| Slideshow background | 1920 x 1080 (16:9) and 1080 x 1350 (4:5) | under 300 KB / 250 KB, no packaging in it |
| Lineup group scene | 1920 x 1080, under 300 KB, plus 1200 x 630 jpg | collection banner and og:image / twitter:image |

### Checking a packaging image before it is installed

Open every image and compare the printed text with the lists below. **The square brackets are part of the approved packaging** and are correct; so is the "TEAR TO OPEN" label on a closed box.

| Carton | Text on the front (all must be present and spelled exactly) |
|---|---|
| RED BURN | MIEL+ logo, 12 SACHETS badge, 22 G EACH, RED BURN, ENDURANCE HONEY, CAFFEINE-FREE, BUILT FOR THE LONG PUSH., BEETROOT · RAW HONEY · SEA SALT, NET WT [264 G], HALAL CERTIFIED, TEAR TO OPEN |
| GOLD | MIEL+ logo, 12 SACHETS badge, 21 G EACH, GOLD, ENERGY HONEY, 150 MG CAFFEINE, TAKE IT BEFORE THE WORK., VANILLA · RAW HONEY · SEA SALT, NET WT [252 G], HALAL CERTIFIED, TEAR TO OPEN |
| CREATINE | MIEL+ logo, 12 SACHETS badge, 20 G EACH, CREATINE, STRENGTH HONEY, 5 G CREATINE, CAFFEINE-FREE, ONE SACHET. EVERY DAY., MICRONIZED CREATINE · RAW HONEY, NET WT [240 G], HALAL CERTIFIED, TEAR TO OPEN |

Side panels read `[12] x 22 G` (RED BURN), `[12] x 21 G` (GOLD) and `[12] x 20 G` (CREATINE). Sachets are matte black with the M+ logo, a HALAL badge, the flavour name, a coloured band with the ingredients and NET WT 22 G / 21 G / 20 G.

Reject an image that has garbled, misspelled or mirrored text, wrong colours, shiny foil sachets, a pomegranate, or golden honey in a RED BURN image (RED BURN honey is red because of the beetroot). RED BURN contains: Raw Honey, Beetroot Powder, Potassium Citrate, Sea Salt, Citric Acid.
