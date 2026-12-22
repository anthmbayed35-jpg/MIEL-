/**
 * MEDIA SLOTS. Put a file at the path below and it appears; a slot with no file falls back to the existing carton and gallery
 * photos, so nothing ever looks broken. Files live in /public/media (served as they are, so export them web-ready).
 * The list of what to supply (names, sizes, ratios) is in docs/MEDIA.md and is generated from this file by tests/unit/media.test.ts.
 *
 * Alt text: lifestyle and background media are decorative (alt=""): the card or section text carries the meaning.
 */
export type MediaSlot = { path: string; width: number; height: number; ratio: string; note: string };

/** The lifestyle images each flavour can have: three, each in 4:5 (cards, phones) and 16:9 (wide panels, desktop). */
export const LIFESTYLE_COUNT = 3;
export const LIFESTYLE_SLUGS = ["gold", "red-burn", "creatine"] as const;

export const MEDIA = {
  /** The single home hero: a finished picture with the headline and the cartons inside it (never cropped). Shown by the default "picture" slide. */
  heroMain: {
    wide: { path: "/media/hero/hero-main-16x9.webp", width: 2688, height: 1520, ratio: "16:9", note: "webp, 2688x1520 (copies at 768, 1280 and 1920 wide); headline in the image, keep the bottom right third under the text empty for the button" } as MediaSlot,
    tall: { path: "/media/hero/hero-main-4x5.webp", width: 1792, height: 2240, ratio: "4:5", note: "webp, 1792x2240 (copies at 480, 768 and 1080 wide); phones; keep the bottom 15% empty for the button" } as MediaSlot,
    alt: "RED BURN, GOLD and CREATINE cartons beside the words: Performance honey, fuel the grind. 100% real honey in three flavors.",
  },
  /** Hero background loop. 6-8 seconds, muted, loops cleanly. mp4 (H.264) is required, webm (VP9) is optional and tried first. Keep each under 2.5 MB. */
  heroVideo: {
    mp4: { path: "/media/hero/hero-loop.mp4", width: 1280, height: 720, ratio: "16:9", note: "H.264 mp4, 1280x720, 6-8 s, no audio track, under 2.5 MB" },
    webm: { path: "/media/hero/hero-loop.webm", width: 1280, height: 720, ratio: "16:9", note: "optional VP9 webm of the same loop, under 2 MB" },
    /** Shown before the video plays, on phones with data-saver, and under reduced motion. It is also the fallback when there is no video. */
    poster: { path: "/media/hero/hero-poster.webp", width: 1920, height: 1080, ratio: "16:9", note: "first frame of the loop, webp, 1920x1080, under 200 KB (dark; text sits on top)" },
  },
  /** Lifestyle image n (1-3) of a flavour in a ratio ("4x5" or "16x9"). */
  lifestyle: (slug: string, n: number, ratio: "4x5" | "16x9"): MediaSlot =>
    ratio === "4x5"
      ? { path: `/media/lifestyle/${slug}-${n}-4x5.webp`, width: 1080, height: 1350, ratio: "4:5", note: "webp, 1080x1350, under 250 KB" }
      : { path: `/media/lifestyle/${slug}-${n}-16x9.webp`, width: 1920, height: 1080, ratio: "16:9", note: "webp, 1920x1080, under 300 KB" },
  /** Slideshow background of a flavour (the three default hero slides): 16:9 for desktop, 4:5 for phones. Smoky flavour-coloured scenes with space for text, no packaging in them. */
  slide: (slug: string, ratio: "4x5" | "16x9"): MediaSlot =>
    ratio === "4x5"
      ? { path: `/media/slides/slide-${slug}-4x5.webp`, width: 1080, height: 1350, ratio: "4:5", note: "webp, 1080x1350, under 250 KB (phones)" }
      : { path: `/media/slides/slide-${slug}-16x9.webp`, width: 1920, height: 1080, ratio: "16:9", note: "webp, 1920x1080, under 300 KB" },
  /** The three cartons together: the collection page banner (16:9), the 1200x630 share image (home, collection) and the transparent cut-out. */
  group: {
    wide: { path: "/media/products/lineup-group-16x9.webp", width: 1920, height: 1080, ratio: "16:9", note: "webp, 1920x1080, under 300 KB" } as MediaSlot,
    og: { path: "/media/products/lineup-group-og.jpg", width: 1200, height: 630, ratio: "1.91:1", note: "jpg, 1200x630, under 250 KB (og:image and twitter:image)" } as MediaSlot,
    cutout: { path: "/media/products/lineup-group-cutout.webp", width: 0, height: 0, ratio: "cut-out", note: "transparent webp, max 2000 px tall, under 300 KB" } as MediaSlot,
  },
  /** Closing call-to-action background (full bleed, dark enough for white text). */
  closing: {
    wide: { path: "/media/cta/closing-cta-16x9.webp", width: 1920, height: 1080, ratio: "16:9", note: "webp, 1920x1080, under 300 KB" } as MediaSlot,
    tall: { path: "/media/cta/closing-cta-4x5.webp", width: 1080, height: 1350, ratio: "4:5", note: "webp, 1080x1350, under 250 KB (phones)" } as MediaSlot,
  },
} as const;

/** Every slot, flat, for the supply list. */
export function allSlots(): MediaSlot[] {
  const out: MediaSlot[] = [MEDIA.heroMain.wide, MEDIA.heroMain.tall, MEDIA.heroVideo.mp4, MEDIA.heroVideo.webm, MEDIA.heroVideo.poster];
  for (const s of LIFESTYLE_SLUGS) for (let n = 1; n <= LIFESTYLE_COUNT; n++) out.push(MEDIA.lifestyle(s, n, "4x5"), MEDIA.lifestyle(s, n, "16x9"));
  for (const s of LIFESTYLE_SLUGS) out.push(MEDIA.slide(s, "16x9"), MEDIA.slide(s, "4x5"));
  out.push(MEDIA.group.wide, MEDIA.group.og, MEDIA.group.cutout);
  out.push(MEDIA.closing.wide, MEDIA.closing.tall);
  return out;
}

/** Smaller copies of the hero poster for phones and tablets (made by `npm run media:sizes`; optional: the 1920 px poster is used when they are missing). */
export const POSTER_WIDTHS = [640, 1024] as const;
export const posterSizePath = (w: number) => `/media/hero/hero-poster-${w}.webp`;

/**
 * Proof media (athlete videos, expert and founder photos, "trusted by" logos) live in /public/media/proof/ and are listed by name in
 * config/social-proof.ts. Nothing here is required: those sections stay hidden until real, approved entries exist.
 */
export const optionalSlots = (): MediaSlot[] => [];
