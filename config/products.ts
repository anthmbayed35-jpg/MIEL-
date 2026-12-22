import { applyCopy } from "./apply-copy";
import { POUCH_PRICE } from "./site";

/**
 * SINGLE SOURCE OF TRUTH for products. New products are added ONLY here:
 * the home lineup, /products/[slug] pages, compare strip, sitemap, metadata,
 * JSON-LD and the cart all read from this list.
 *
 * Any value that is `null` renders as a clean "TBC" on the product page. Never invent values.
 */

/**
 * Photo roles. The cut-outs (transparent, shown with object-fit contain on a flavour panel): "carton" = the front of the box (cards, menu, cart,
 * collection, share images), "carton-angle" = the angled box (hero, colour blocks), "sachets" = the loose sachets. "extra" = a 4:5 scene of the
 * product gallery. The four old roles (pouch-hero, flat-lay, sachet-open, ingredients) only exist so rows already in a database keep loading.
 */
export type PhotoKind = "carton" | "carton-angle" | "sachets" | "extra" | "pouch-hero" | "flat-lay" | "sachet-open" | "ingredients";
/** `src` is the base path (no size/extension) of files made by `npm run images`. */
export type ProductPhoto = { kind: PhotoKind; src: string; alt: string; label: string; /** where a 4:5 crop keeps its focus, percent from the left and the top (set in the admin; centre when missing) */ focal?: { x: number; y: number } };
export type Fact = { label: string; value: string | null };
export type Step = { title: string; text: string };
export type Block = { title: string; text: string };
export type Faq = { q: string; a: string };

export type Product = {
  id: string;
  /** URL slug: /products/[slug]. */
  slug: string;
  name: string;
  descriptor: string;
  flavor: string;
  /** Space Mono spec line used on cards. TODO: confirm every figure before launch. */
  spec: string;
  /** Price of one 12-sachet box (the carton), in config currency. */
  price: number;
  /** Soft glow colour behind cards / gallery (rgba). */
  glow: string;
  /**
   * The picture at the top of the lineup and collection cards (Admin > Products > [product] > Photos > Card image). Missing = the primary photo.
   * "cover" fills the 4:5 top of the card; "contain" stands a cut-out upright on the dark studio backdrop, never cropped.
   */
  card?: ProductPhoto & { fit: "cover" | "contain" };
  /** Alt text for the placeholder card image (used until photos are added). */
  imageAlt: string;
  /**
   * The cut-outs (carton, carton-angle, sachets) and then the gallery scenes (extra) in gallery order. May be empty or shorter:
   * missing slots show labelled placeholders. Run `npm run images` after adding originals to /assets-src.
   */
  images: ProductPhoto[];
  /** Optional ready-made 1200x630 share image under /public (else a generated one is used). */
  ogImage?: string;
  /** Set when products come from the database. */
  kind?: "single" | "bundle";
  compareAtPrice?: number | null;
  sachetCount?: number;
  /** Set from the live stock level: true when nothing is left to sell. */
  soldOut?: boolean;
  seoTitle?: string | null;
  seoDescription?: string | null;

  // ---- product page ----
  /** Two-line description (placeholder copy, edit freely). */
  description: string;
  /** One benefit headline under the name (config/copy.ts). */
  headline?: string;
  /** Glass chip row under the name. */
  chips: string[];
  /** Short key spec for the compare strip. */
  compareSpec: string;
  /** Spec table. null value = TBC. */
  facts: Fact[];
  ingredients: string | null;
  allergens: string | null;
  /** Caffeine / creatine notice, shown as a warning block on the page. null = TBC. */
  warning: string | null;
  howTo: Step[];
  why: Block[];
  faqs: Faq[];
  /** Page copy added by applyCopy() (config/copy.ts): tagline, body, why-today line, take-it-when tags, old-routine comparison, home moment card. */
  pageCopy?: {
    descriptor3: string;
    stat: { value: string; unit: string; caption: string };
    stats: { value: string; unit: string; caption: string }[];
    tagline: string;
    taglineShort: string;
    body: string;
    whyToday: string;
    takeWhen: string[];
    compare: { old: string; now: string };
    moment: { label: string; category: string; line: string };
  };
};

/** Labels for gallery slots that have no photo yet (same order as photos). */
export const SLOT_PLACEHOLDERS = ["CARTON FRONT", "CARTON ANGLE", "SINGLE SACHET", "LIFESTYLE"];
// The marketing copy (descriptions, chips, benefits, how-to, FAQ) is in config/copy.ts and is applied by applyCopy() below.
// The text in the entries is only the fallback shape; do not edit it here.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
const commonFaqs = (_name: string): Faq[] => [];

const baseProducts: Product[] = [
  {
    id: "red-burn",
    slug: "red-burn",
    name: "RED BURN",
    descriptor: "Endurance Honey",
    flavor: "Beetroot",
    spec: "22G · CARBS 17G · STIM-FREE",
    price: POUCH_PRICE,
    glow: "rgba(184, 20, 62, 0.45)", // #B8143E
    imageAlt: "RED BURN Endurance Honey carton, 12 sachets",
    images: [
      { kind: "carton", src: "/images/products/red-burn/red-burn-carton-front", label: "CARTON", alt: "RED BURN carton, 12 sachets" },
      { kind: "carton-angle", src: "/images/products/red-burn/red-burn-carton-angle", label: "CARTON", alt: "RED BURN carton, angled view" },
      { kind: "sachets", src: "/images/products/red-burn/red-burn-sachets", label: "SACHETS", alt: "Three RED BURN sachets, matte black with the M+ logo" },
      { kind: "extra", src: "/images/products/red-burn/red-burn-gallery-3", label: "SACHET", alt: "RED BURN sachet with red honey pouring, beside sliced beetroot and sea salt" },
    ],
    ogImage: "/images/og/red-burn.png",
    description: "Made with beetroot and 100% real honey. Built for the long run, the long ride, the long grind.",
    chips: ["12 sachets", "22 g each", "Stim-free"],
    compareSpec: "22G · STIM-FREE",
    facts: [
      { label: "Flavor", value: "Beetroot" },
      { label: "Sachet size", value: "22 g" },
      { label: "Sachets per box", value: "12" },
      { label: "Carbs per sachet", value: "17 g" }, // from brief example; confirm
      { label: "Caffeine", value: "Stim-free" },
      { label: "Energy", value: null },
      { label: "Sodium", value: null },
      { label: "Shelf life", value: null },
    ],
    ingredients: "Raw Honey, Beetroot Powder, Potassium Citrate, Sea Salt, Citric Acid",
    allergens: null,
    warning: null,
    howTo: [
      { title: "Before", text: "Take one sachet before a long effort." },
      { title: "During", text: "Take another during, as the effort drags on." },
      { title: "Repeat", text: "Carry a few. Repeat as needed on long days." },
    ],
    why: [
      { title: "Built for distance", text: "Honey carbs made for efforts that go long." },
      { title: "Stim-free", text: "No caffeine. Use it any time of day." },
      { title: "Easy to carry", text: "One tear-open sachet. No chewing, no mixing." },
    ],
    faqs: [
      { q: "What's in it?", a: "Raw honey with beetroot. Full ingredient list in the section above. [PLACEHOLDER]" },
      { q: "When should I take it?", a: "Before and during long efforts like runs and rides. [PLACEHOLDER]" },
      { q: "Is it stim-free?", a: "Yes. RED BURN has no caffeine. [PLACEHOLDER]" },
      ...commonFaqs("RED BURN"),
    ],
  },
  {
    id: "gold",
    slug: "gold",
    name: "GOLD",
    descriptor: "Energy Honey",
    flavor: "Vanilla + 150mg caffeine",
    spec: "~21G · 150MG CAFFEINE",
    price: POUCH_PRICE,
    glow: "rgba(245, 180, 0, 0.4)", // #F5B400
    images: [
      { kind: "carton", src: "/images/products/gold/gold-carton-front", label: "CARTON", alt: "GOLD carton, 12 sachets" },
      { kind: "carton-angle", src: "/images/products/gold/gold-carton-angle", label: "CARTON", alt: "GOLD carton, angled view" },
      { kind: "sachets", src: "/images/products/gold/gold-sachets", label: "SACHETS", alt: "Three GOLD sachets, matte black with the M+ logo" },
      { kind: "extra", src: "/images/products/gold/gold-gallery-1", label: "CARTON", alt: "GOLD carton beside vanilla pods and a vanilla flower, with honey dripping" },
      { kind: "extra", src: "/images/products/gold/gold-gallery-2", label: "SACHETS", alt: "GOLD carton with three sachets standing in front, beside a vanilla pod" },
      { kind: "extra", src: "/images/products/gold/gold-gallery-3", label: "SACHET", alt: "GOLD sachet with honey pouring, on dark slate beside vanilla pods" },
    ],
    ogImage: "/images/og/gold.png",
    imageAlt: "GOLD Energy Honey carton, 12 sachets",
    description: "Smooth vanilla honey with 150mg of caffeine per sachet. Take it before you train and go.",
    chips: ["12 sachets", "~21 g each", "150 mg caffeine"],
    compareSpec: "~21G · 150MG CAFFEINE",
    facts: [
      { label: "Flavor", value: "Vanilla" },
      { label: "Sachet size", value: "~21 g" },
      { label: "Sachets per box", value: "12" },
      { label: "Caffeine per sachet", value: "150 mg" },
      { label: "Carbs per sachet", value: null },
      { label: "Energy", value: null },
      { label: "Sodium", value: null },
      { label: "Shelf life", value: null },
    ],
    ingredients: null,
    allergens: null,
    // TODO: replace with final, approved wording.
    warning:
      "Contains caffeine. Not recommended for children, pregnant or breastfeeding women, or people sensitive to caffeine.",
    howTo: [
      { title: "20 to 30 min before", text: "Take one sachet 20 to 30 minutes before training." },
      { title: "Train", text: "Warm up, then go. That's the plan." },
      { title: "Mind your total", text: "Keep an eye on your caffeine across the day." },
    ],
    why: [
      { title: "Pre-workout punch", text: "150mg of caffeine in a honey sachet." },
      { title: "Smooth vanilla", text: "Easy to take, easy to like." },
      { title: "Pocket-sized", text: "Tear, take, train." },
    ],
    faqs: [
      { q: "What's in it?", a: "Honey with vanilla and 150mg of caffeine per sachet. Full ingredient list in the section above. [PLACEHOLDER]" },
      { q: "When should I take it?", a: "20 to 30 minutes before training. [PLACEHOLDER]" },
      { q: "Is it stim-free?", a: "No. GOLD contains 150mg of caffeine per sachet. RED BURN and CREATINE are stim-free. [PLACEHOLDER]" },
      ...commonFaqs("GOLD"),
    ],
  },
  {
    id: "creatine",
    slug: "creatine",
    name: "CREATINE",
    descriptor: "Strength Honey",
    flavor: "5g creatine",
    spec: "20G · 5G CREATINE · STIM-FREE",
    price: POUCH_PRICE,
    glow: "rgba(77, 163, 255, 0.4)", // #4DA3FF
    images: [
      { kind: "carton", src: "/images/products/creatine/creatine-carton-front", label: "CARTON", alt: "CREATINE carton, 12 sachets" },
      { kind: "carton-angle", src: "/images/products/creatine/creatine-carton-angle", label: "CARTON", alt: "CREATINE carton, angled view" },
      { kind: "sachets", src: "/images/products/creatine/creatine-sachets", label: "SACHETS", alt: "Three CREATINE sachets, matte black with the M+ logo" },
      { kind: "extra", src: "/images/products/creatine/creatine-gallery-1", label: "CARTON", alt: "CREATINE carton in front of a weight plate, with honey dripping" },
      { kind: "extra", src: "/images/products/creatine/creatine-gallery-2", label: "SACHETS", alt: "CREATINE carton with three sachets standing in front, honey droplets on dark slate" },
      { kind: "extra", src: "/images/products/creatine/creatine-gallery-3", label: "SACHET", alt: "CREATINE sachet with honey pouring, beside a weight plate" },
    ],
    ogImage: "/images/og/creatine.png",
    imageAlt: "CREATINE Strength Honey carton, 12 sachets",
    description: "5g of creatine in every honey sachet. No scoops, no powder, no mess. Built for strength days.",
    chips: ["12 sachets", "20 g each", "5 g creatine"],
    compareSpec: "20G · 5G CREATINE",
    facts: [
      { label: "Flavor", value: null },
      { label: "Sachet size", value: "20 g" },
      { label: "Sachets per box", value: "12" },
      { label: "Creatine per sachet", value: "5 g" },
      { label: "Caffeine", value: "Stim-free" },
      { label: "Carbs per sachet", value: null },
      { label: "Energy", value: null },
      { label: "Shelf life", value: null },
    ],
    ingredients: null,
    allergens: null,
    warning: null, // TBC: creatine notice
    howTo: [
      { title: "Daily", text: "Take one sachet a day." },
      { title: "Any time", text: "Before, after, or on rest days. Your call." },
      { title: "Stay consistent", text: "Make it part of your routine." },
    ],
    why: [
      { title: "5g per sachet", text: "A full serving of creatine in one tear-open sachet." },
      { title: "No scoops", text: "No powder, no shaker, no mess." },
      { title: "Stim-free", text: "No caffeine. Take it any time." },
    ],
    faqs: [
      { q: "What's in it?", a: "Honey with 5g of creatine per sachet. Full ingredient list in the section above. [PLACEHOLDER]" },
      { q: "When should I take it?", a: "Once a day, any time that suits you. [PLACEHOLDER]" },
      { q: "Is it stim-free?", a: "Yes. CREATINE has no caffeine. [PLACEHOLDER]" },
      ...commonFaqs("CREATINE"),
    ],
  },
];

/** The default card image of a flavour: the matched studio picture made by scripts/make-card-images.mjs (straight carton, same size and place). */
export const studioCard = (slug: string, name: string): ProductPhoto & { fit: "cover" } => ({ kind: "extra", src: `/images/products/${slug}/${slug}-card`, alt: `${name} carton, 12 sachets`, label: "CARD", fit: "cover" });

export const products: Product[] = baseProducts.map((p) => applyCopy({ ...p, card: studioCard(p.slug, p.name) }));

export const getProduct = (slug: string) => products.find((p) => p.slug === slug);

export const findPhoto = (p: Product, kind: PhotoKind) => p.images.find((i) => i.kind === kind);

/** The cut-out roles: drawn with object-fit contain on a flavour panel, never cropped. */
export const CUTOUT_KINDS: PhotoKind[] = ["carton", "carton-angle", "sachets"];
export const isCutout = (k: PhotoKind) => CUTOUT_KINDS.includes(k);

/**
 * The primary photo of the product (lineup cards, collection tiles, menu, cart, order page, share image): the FIRST photo of the record. The admin's
 * "set as primary" moves a photo to the top; the config lists the carton front first.
 */
export const packshot = (p: Product): ProductPhoto | undefined => p.images[0];

/** The 4:5 scenes of the product, in gallery order (the cut-outs and the old roles are not scenes). */
export const scenes = (p: Product): ProductPhoto[] => p.images.filter((i) => i.kind === "extra");

/**
 * The photos of the product gallery: EXACTLY the product's saved photos, in the order the admin saved them, the primary (first) one first. Nothing is
 * added (no default, seeded or lifestyle pictures) and nothing is dropped (the carton cut-outs and the sachets are saved photos too and are drawn
 * with object-fit contain on the flavour panel). A product with no saved photos gets an empty list: the gallery then shows its labelled placeholders.
 * The carton front opens the gallery because it is the primary photo (the config and the admin list it first); the admin's "set as primary" is what
 * changes that, not a rule in the code.
 */
export function galleryPhotos(p: Pick<Product, "images">): ProductPhoto[] {
  return [...p.images];
}

/** The slideshow background of a flavour (public/media/slides, see docs/MEDIA.md): a smoky flavour-coloured scene, used behind text. */
export const slideBg = (slug: string): ProductPhoto => ({ kind: "extra", src: `/media/slides/slide-${slug}-16x9.webp`, alt: "", label: "BACKGROUND" });
