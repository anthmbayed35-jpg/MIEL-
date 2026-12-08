/**
 * ALL storefront copy lives here (home page, product pages, page titles). Review it in docs/COPY.md (generated from this file:
 * `UPDATE_COPY_DOC=1 npx vitest run tests/unit/copy.test.ts`).
 *
 * OVERALL PURPOSE: a visitor must understand within 10 seconds that this is honey fuel for their next session, that it is easier than
 * what they do now, and tap Shop. Every block below has ONE job, written next to it ("JOB:") and in the Purpose column of docs/COPY.md.
 * Keep the job in mind when editing the words.
 *
 * TWO MODES. COPY_CLAIMS (environment variable, read per request) defaults to ON. COPY_CLAIMS=off switches every product line to the
 * facts-only fallback (what is printed on the pack, nothing about what it does for you). Both modes are complete pages.
 *
 * HARD LIMITS (tests/unit/copy.test.ts fails the build on these words in ANY copy string): burn (except the product name RED BURN),
 * fat loss, lose weight, muscle gain, cure, treat, prevent, guarantee, boost, transform. No competitor names, no fake reviews, ratings or
 * sales numbers, no scarcity, no offers. Anything unconfirmed (serving timing, allergens, shelf life, delivery promises, warnings) is TBC.
 */
export const TBC = "TBC";
/** Text shown where an answer is not confirmed yet. Contains the TBC marker, so tests and the doc can find every one. */
export const TBC_NOTE = "TBC. We are confirming this and will update it here.";

export type Step = { title: string; text: string };
export type Qa = { q: string; a: string };

/** Copy for one product. Fields marked JOB say what the block is for. */
export type ProductCopy = {
  /** JOB: the product's type name, as printed on the pack (ENDURANCE HONEY). Mono label above the headline, the second line of the hero slide, the page title. */
  tagline: string;
  /** Short form of the tagline for tight spaces. */
  taglineShort: string;
  /** JOB: create desire by saying what the product does for them. */
  headline: string;
  /** JOB: the one paragraph that explains it, in plain words. */
  body: string;
  /** JOB: a reason to act now without pressure. Shown beside the price and the add-to-cart button. */
  whyToday: string;
  /** JOB: make them picture the exact moment of use. Three suggestions, never instructions. */
  takeWhen: string[];
  /** JOB: three reasons to believe it. */
  benefits: [Step, Step, Step];
  /** JOB: show what they gain by switching. No brand names. */
  compare: { old: string; now: string };
  /** The product type name shown under the product name: ENDURANCE HONEY, ENERGY HONEY, STRENGTH HONEY (cards, colour blocks, menu, moment cards). Two words; the field keeps its old name. */
  descriptor3: string;
  /** The one confirmed number a product leads with (feature panel numerals). Only facts printed on the pack. */
  stat: { value: string; unit: string; caption: string };
  /** Four confirmed callouts for the colour block (2x2 grid, big numerals). Only facts printed on the pack or confirmed by the team. */
  stats: { value: string; unit: string; caption: string }[];
  /** One line for cards, share text and search snippets. */
  description: string;
  /** JOB: let the visitor spot themselves on the home page and route them to this flavour. */
  moment: { label: string; category: string; line: string };
  /** Glass chips in "What you get". */
  chips: string[];
  /** Short key spec line for cards. */
  spec: string;
  /** Warning block next to the buy box (null = none). */
  warning: string | null;
  /** JOB: remove the last doubts. */
  faqs: Qa[];
};

const SAFE_FAQ = "If you have a medical condition, are pregnant or breastfeeding, or are under 18, check with your doctor first.";
const common = (): Qa[] => [
  { q: "Is it halal certified?", a: "Every pack carries the HALAL CERTIFIED mark." },
  { q: "How many sachets are in a box?", a: "12 sachets in every box." },
  { q: "Do I need water with it?", a: TBC_NOTE },
  { q: "How do I store it?", a: TBC_NOTE },
  { q: "Who should check with a doctor first?", a: SAFE_FAQ },
];

/** Shared by both modes. */
const SHARED = {
  /** JOB (delivery lines): say the one delivery fact once, with the live flat fee. */
  deliveryFact: (fee: string) => `${fee} DELIVERY ACROSS LEBANON`,
  deliveryNote: (fee: string) => `+ ${fee} delivery across Lebanon`,
  /** JOB (facts ticker): the true facts that make it feel safe to tap, always moving, in one line. */
  ticker: ["HALAL CERTIFIED", "STIM-FREE (RED BURN)", "RAW HONEY", "NO MIXING", "NO SCOOP", "12 SACHETS PER BOX"],
  /** JOB (hero chips): the three facts that matter before scrolling. */
  heroChips: ["12 SACHETS", "HALAL CERTIFIED", "100% REAL HONEY"],
  /** JOB (hero): say what it is and who it is for in 3 seconds, then one button. */
  hero: { headline1: "Fuel the", headline2: "grind.", cta: "SHOP THE LINEUP" },
  /** JOB (pick your moment): let the visitor spot themselves and route them to the right flavour. */
  moments: { kicker: "PICK YOUR MOMENT", title1: "What are you", title2: "training for?", cta: "SHOP" },
  /** JOB (announcement strip): the three confirmed facts, always the same. No offer, no countdown, not dismissible. */
  announcement: "FUEL THE GRIND · DELIVERY ACROSS LEBANON · HALAL CERTIFIED",
  /** JOB (order confirmation, /order/<token>): celebrate the order, say what happens next, then two buttons. No claims, no offer. */
  order: {
    headline: "Order placed",
    line: "FUEL THE GRIND. Your sachets are on the way to you.",
    next: "We will confirm delivery details with you on WhatsApp.",
    refLabel: "ORDER",
    whatsapp: "WHATSAPP US",
    continue: "CONTINUE SHOPPING",
    replay: "REPLAY ANIMATION",
    /** The private customer page /o/<token> (the QR code on the invoice and packing slip). */
    page: {
      title: "YOUR ORDER",
      line: "FUEL THE GRIND.",
      sub: "Run it back whenever you are ready.",
      status: { placed: "Placed", confirmed: "Confirmed", out_for_delivery: "Out for delivery", delivered: (date: string) => `Delivered on ${date}`, cancelled: "Cancelled", refused: "Refused", returned: "Returned" },
      different: "Choose different flavours",
      reorderAdded: "Added to your cart.",
      reorderMissing: (names: string) => `We could not add: ${names}. It is sold out or not available right now. The rest is in your cart.`,
      reorderNone: "Nothing from this order is available right now. Choose from the lineup instead.",
      steps: { placed: "Placed", confirmed: "Confirmed", out_for_delivery: "Out for delivery", delivered: "Delivered", cancelled: "Cancelled", refused: "Refused", returned: "Returned" },
      cod: (amount: string) => `Cash on delivery: pay ${amount} when your order arrives.`,
      area: "DELIVERY AREA",
      phone: "PHONE",
      whatsapp: "WHATSAPP US ABOUT THIS ORDER",
      again: "ORDER AGAIN",
      /** The tracking page /t/<token> and the lookup page /track. */
      track: {
        title: "TRACK YOUR ORDER",
        lookupTitle: "Track your order",
        lookupSub: "Enter your order number and the phone number you used.",
        orderNumber: "Order number",
        phone: "Phone number",
        button: "TRACK",
        notFound: "We could not find that order. Check the number and the phone and try again.",
        locked: "Too many tries. Please wait a few minutes, or message us on WhatsApp.",
        pay: (amount: string) => `Pay ${amount} in cash when your order arrives.`,
        items: "YOUR ITEMS",
        confirmBtn: "TRACK YOUR ORDER",
        copy: "Copy link",
        copied: "Copied",
        share: "Share on WhatsApp",
        shareText: (ref: string, link: string) => `My MIEL+ order ${ref}. Track it here: ${link}`,
      },
      testLabel: "TEST ORDER",
      testNote: "This is a test order. It is not a real sale.",
      notFoundTitle: "Order not found",
      notFoundText: "We could not find that order. Check the link or the QR code and try again.",
      print: { scan: "SCAN TO ORDER AGAIN", tagline: "HONEY SPORTS NUTRITION · LEBANON" },
    },
  },
  /** JOB (WhatsApp updates the team opens from the admin): the default message per status, with {first_name}, {order_number} and {tracking_link}. Editable in Admin > Settings. Brand voice, no claims. */
  whatsappUpdates: {
    confirmed: "Hi {first_name}, it's MIEL+. Your order {order_number} is confirmed. Follow it here: {tracking_link}",
    out_for_delivery: "Hi {first_name}, it's MIEL+. Your order {order_number} is out for delivery. Follow it here: {tracking_link}",
    delivered: "Hi {first_name}, it's MIEL+. Your order {order_number} was delivered. Fuel the grind. Details: {tracking_link}",
  },
  /** JOB (header): the floating pill: menu, logo, cart. The menu holds the places a visitor goes and the "shop by moment" panel. */
  nav: { shop: "SHOP THE LINEUP", faq: "FAQ", menu: "MENU", close: "CLOSE MENU", panelTitle: "THE LINEUP", panelAll: "SEE ALL PRODUCTS" },
  /** JOB (collection page, /collections/the-lineup): every product in one place, one line of context, the confirmed facts, nothing else. */
  collection: {
    title: "THE LINEUP",
    line: "Three honeys. One job: fuel the grind.",
    facts: "HALAL CERTIFIED · 12 SACHETS PER BOX · DELIVERY ACROSS LEBANON",
    seoTitle: "The Lineup | MIEL+",
    seoDescription: "The full MIEL+ lineup of honey sports-nutrition sachets. 12 sachets per box, halal certified, delivered across Lebanon.",
    home: "HOME",
    notify: "ASK ON WHATSAPP",
    notifyText: "Hi MIEL+, please tell me when {name} is back.",
  },
  /** JOB (hero fact pill): where other sites show ratings, we show two confirmed facts. Never a rating, a count of sales or of athletes. */
  heroPill: "HALAL CERTIFIED · 12 SACHETS PER BOX",
  /** JOB (lineup): three ways to fuel, side by side, with the price and ADD TO CART in reach. */
  lineup: {
    kicker: "THE LINEUP",
    title1: "Three ways",
    title2: "to fuel.",
    twelve: "12 SACHETS",
    perPouch: "per box",
    perSachet: "per sachet",
    add: "ADD TO CART",
    carousel: "Flavours",
    badges: ["12 SACHETS", "NO MIXING", "HALAL CERTIFIED", "POCKET-SIZE"],
    inside: { title: "WHAT'S IN IT?", items: [
      { name: "RED BURN", line: "Beetroot honey. Stim-free." },
      { name: "GOLD", line: "Vanilla honey with 150 mg of caffeine and L-theanine." },
      { name: "CREATINE", line: "5 g of creatine in every honey sachet." },
    ] },
    use: { title: "HOW DO I USE IT?" },
    box: { title: "BUILD YOUR BOX", line: "Pick how many boxes of each flavour.", total: "Total", add: "ADD BOX TO CART", pouches: "boxes" },
  },
  /** JOB (colour blocks): one full-bleed block per product in its flavour colour: a huge three-word headline and four confirmed callouts. */
  blocks: { shop: "SHOP", statsLabel: "THE FACTS" },
  /** JOB (ingredients): what goes in, as photos. Only confirmed ingredients; a card whose copy is TBC is hidden. */
  ingredients: {
    kicker: "WHAT GOES IN",
    title1: "What goes",
    title2: "in.",
    cards: [
      { key: "honey", name: "Honey", line: "Made with 100% real honey.", tag: "" },
      { key: "beetroot", name: "Beetroot", line: "Beetroot in raw honey. Stim-free.", tag: "RED BURN" },
      { key: "caffeine", name: "Caffeine + L-theanine", line: "150 mg of caffeine with L-theanine in every GOLD sachet.", tag: "GOLD" },
      { key: "creatine", name: "Creatine", line: "5 g of creatine in every CREATINE sachet.", tag: "CREATINE" },
    ],
  },
  /** JOB (when to use): let the visitor spot their moment and go to the right product. Anchor: #moments. */
  whenToUse: {
    kicker: "WHEN TO USE",
    title1: "Pick your",
    title2: "moment.",
    onTheGo: { label: "ON THE GO", line: "Fits any pocket or gym bag." },
    cta: "SHOP THE LINEUP",
  },
  /** JOB (honey statement): a calm pause that says honey is the base. NEEDS OWNER APPROVAL of the headline; the lines are approved copy. */
  honey: { kicker: "THE BASE", title1: "Honey", title2: "first.", lines: ["Raw honey as the base.", "Made with 100% real honey."] },
  /** JOB (comparison): factual, non-disparaging attributes of product TYPES (no brand names). EVERY ROW NEEDS OWNER APPROVAL before launch (docs/COPY.md). */
  compare: {
    kicker: "HOW IT COMPARES",
    title1: "MIEL+ vs",
    title2: "the usual.",
    cols: ["MIEL+", "ENERGY GELS", "ENERGY DRINKS", "PRE-WORKOUT", "COFFEE"],
    /** The four alternatives on a phone (below 640px the table becomes one card per row). */
    shortCols: ["GELS", "DRINKS", "PRE-WORKOUT", "COFFEE"],
    rows: [
      { label: "Fits in a pocket", cells: ["Yes", "Yes", "Varies", "Varies", "No"] },
      { label: "No scoop or mixing", cells: ["Yes", "Yes", "Yes", "Varies", "No"] },
      { label: "Halal certified", cells: ["Yes", "Varies", "Varies", "Varies", "Varies"] },
      { label: "Stim-free option", cells: ["Yes (RED BURN)", "Varies", "Varies", "Varies", "Varies"] },
    ],
    note: "A general comparison of product types. It names no brand.",
  },
  /** JOB (social proof): real words, faces and names, only when they exist (config/social-proof.ts, approved reviews, approved photos). Never placeholders. */
  proof: {
    expert: "BACKED BY",
    reviews: { kicker: "PEOPLE WHO TRAIN", title1: "In their", title2: "words." },
    athletes: { kicker: "ATHLETES", title1: "Fueled by", title2: "athletes.", play: "PLAY" },
    gallery: { kicker: "FUELED BY YOU", title1: "Fueled", title2: "by you." },
    trusted: { kicker: "TRUSTED BY", title1: "Trusted", title2: "by." },
    founder: { kicker: "THE FOUNDER", hi: "HI, I'M", play: "PLAY" },
  },
  /** JOB (footer): the slogan, the ways to reach us, and where to follow. Mail is not required: a WhatsApp link replaces a newsletter field. */
  footer: {
    slogan: "Fuel the grind.",
    shop: "Shop",
    help: "Help",
    company: "Company",
    contact: "Contact",
    follow: "Follow",
    halal: "HALAL CERTIFIED",
    payments: "We take cash on delivery.",
    join: "Join on WhatsApp",
    joinLine: "Updates from MIEL+, on WhatsApp.",
    disclaimer: SAFE_FAQ,
  },
  /** JOB (mini add-to-cart bar, phones): buying stays one tap after the lineup scrolls away. */
  miniBar: { add: "ADD TO CART", choose: "Choose a flavour" },
  /** JOB (closing band): mirrors the hero: the three boxes, FUEL THE GRIND and one pill button. */
  closing: { title1: "Fuel the", title2: "grind.", cta: "SHOP THE LINEUP" },
  /** JOB (closing section): one last clear action. */
  finalCta: { title1: "Pick your moment.", title2: "Rip. Sip. Go.", cta: "SHOP THE LINEUP" },
  /** JOB (rip sip go): make it feel effortless: three verbs, one line each. Water guidance is TBC. */
  howTo: {
    kicker: "HOW TO USE",
    title: "Rip. Sip. Go.",
    steps: [
      { title: "Rip", text: "Tear the notch." },
      { title: "Sip", text: "Squeeze or sip straight." },
      { title: "Go", text: "Get on with it." },
    ] as Step[],
    timingNote: `Water guidance: ${TBC}.`,
  },
  product: {
    /** JOB: make them picture the exact moment of use. */
    takeWhenLabel: "TAKE IT WHEN",
    /** JOB: three reasons to believe it. */
    benefitsKicker: "WHY THIS ONE",
    benefitsTitle: "Three reasons.",
    /** JOB: show what they gain by switching. */
    compareKicker: "OLD ROUTINE VS THE SACHET",
    compareTitle: "Skip the routine.",
    compareOld: "THE OLD WAY",
    compareNew: "THE SACHET",
    /** JOB: make the value clear and soften the price. */
    getKicker: "WHAT YOU GET",
    getTitle: "In every box.",
    getLine: "12 sachets in one box.",
    /** JOB: the facts table, honest about what is not confirmed. */
    /** JOB: a full-bleed moment of flavour before the facts: what is in it (details TBC until supplied). */
    bannerKicker: "WHAT IS IN IT",
    bannerTbc: "Ingredient list: TBC.",
    insideKicker: "THE FACTS",
    insideTitle: "Full details.",
    faqKicker: "FAQ",
    faqTitle: "Questions.",
    trust: ["100% real honey", "Halal certified", "Cash on delivery"],
  },
  /** JOB (home FAQ): remove the last doubts about delivery and the basics. */
  homeFaq: [
    { q: "What is MIEL+?", a: "Honey fuel in single-serve sachets: made with 100% real honey, the dose already set, nothing to mix." },
    { q: "How many sachets are in a box?", a: "12 sachets in every box." },
    { q: "How much caffeine is in GOLD?", a: "150 mg of caffeine per sachet, with L-theanine." },
    { q: "Is it halal certified?", a: "Every pack carries the HALAL CERTIFIED mark." },
    { q: "Do you deliver in Lebanon?", a: "Yes. We deliver across Lebanon for a flat {fee} delivery fee. We confirm delivery details with you on WhatsApp." },
    { q: "How do I pay?", a: "Cash on delivery: you pay when it arrives." },
    { q: "Is it stim-free?", a: "RED BURN and CREATINE are stim-free. GOLD contains 150 mg of caffeine per sachet." },
    { q: "Do I need water with it?", a: TBC_NOTE },
    { q: "How do I store it?", a: TBC_NOTE },
    { q: "Who should check with a doctor first?", a: SAFE_FAQ },
  ] as Qa[],
};

const ON = {
  ...SHARED,
  /** JOB (hero): the mono label under the logo, i.e. what this brand is. */
  brandTagline: "HONEY FOR PERFORMANCE",
  hero: {
    ...SHARED.hero,
    sub: "Honey fuel that does the work: quick carbs, the exact dose, nothing to mix. Rip. Sip. Go.",
  },
  /** JOB (site title and share text): the brand in one line. */
  site: { title: "MIEL+ | Performance Honey", description: "Honey fuel for your next session. Made with 100% real honey, in sachets with the exact dose and nothing to mix. Rip. Sip. Go. Delivered across Lebanon." },
};

const OFF = {
  ...SHARED,
  brandTagline: "HONEY FOR TRAINING",
  hero: {
    ...SHARED.hero,
    sub: "Made with 100% real honey, in a sachet with the dose already set. Nothing to mix. Rip. Sip. Go.",
  },
  site: { title: "MIEL+ | Performance Honey", description: "Performance honey. Made with 100% real honey, in sachets with the dose already set and nothing to mix. Delivered across Lebanon." },
};

export type Copy = typeof ON;

/** The default is ON. Only COPY_CLAIMS=off (any case) switches to the facts-only lines. Read per request, so a restart is enough. */
export const claimsOn = () => String(process.env.COPY_CLAIMS ?? "").trim().toLowerCase() !== "off";
export const copyFor = (claims: boolean): Copy => (claims ? ON : OFF);
export const copy = (): Copy => copyFor(claimsOn());

const PRODUCTS_ON: Record<string, ProductCopy> = {
  gold: {
    descriptor3: "Energy honey",
    stat: { value: "150", unit: "mg", caption: "caffeine + L-theanine" },
    stats: [
      { value: "150", unit: "mg", caption: "caffeine + L-theanine" },
      { value: "~21", unit: "g", caption: "per sachet" },
      { value: "12", unit: "", caption: "sachets per box" },
      { value: "0", unit: "", caption: "mixing" },
    ],
    tagline: "ENERGY HONEY",
    taglineShort: "ENERGY HONEY",
    headline: "Take it before the work.",
    body: "150 mg of caffeine to help you feel alert and focused, with L-theanine and honey's quick-digesting carbohydrates, in smooth vanilla honey. Rip it open in the car park. Nothing to mix.",
    whyToday: "Your next session is the reason.",
    takeWhen: ["Car park", "Desk", "Pre-session"],
    benefits: [
      { title: "Alert and focused, before you start", text: "150 mg of caffeine with L-theanine." },
      { title: "Quick carbs in every sachet", text: "Honey's fast-digesting carbohydrates in the same sachet." },
      { title: "Nothing to mix", text: "No powder, no shaker, no waiting: tear, sip, go." },
    ],
    compare: { old: "Measure, mix, wait", now: "Rip, sip, go" },
    description: "150 mg of caffeine with L-theanine in vanilla honey. Take it before the work.",
    moment: { label: "BEFORE THE WORK", category: "ENERGY HONEY", line: "150 mg of caffeine with L-theanine in vanilla honey. Rip it open in the car park." },
    chips: ["12 sachets", "~21 g each", "150 mg caffeine"],
    spec: "~21G · 150 MG CAFFEINE",
    warning: `Contains 150 mg of caffeine per sachet. Full caffeine advice: ${TBC}.`,
    faqs: [...common(), { q: "How much caffeine is in a sachet?", a: "150 mg of caffeine per sachet." }],
  },
  "red-burn": {
    descriptor3: "Endurance honey",
    stat: { value: "22", unit: "g", caption: "per sachet" },
    stats: [
      { value: "22", unit: "g", caption: "per sachet" },
      { value: "12", unit: "", caption: "sachets per box" },
      { value: "0", unit: "", caption: "caffeine: stim-free" },
      { value: "0", unit: "", caption: "mixing" },
    ],
    tagline: "ENDURANCE HONEY",
    taglineShort: "ENDURANCE HONEY",
    headline: "Built for the long push.",
    body: "Honey is fast-digesting carbohydrate your muscles can use while you move, past the hour mark when the tank runs low. Beetroot and sea salt in raw honey. No caffeine, so it fits any time of day.",
    whyToday: "Try it on a training day, not on race day.",
    takeWhen: ["Long run", "Long ride", "Hour two"],
    benefits: [
      { title: "Carbs that keep moving with you", text: "Fast-digesting carbohydrate you can use while you move." },
      { title: "Stim-free", text: "No caffeine, so it fits any time of day." },
      { title: "Nothing to mix, nothing to carry but the sachet", text: "Tear it, take it, keep going." },
    ],
    compare: { old: "Bottle, powder, mixing", now: "A sachet in your pocket" },
    description: "Fast-digesting honey carbs with beetroot. Stim-free.",
    moment: { label: "THE LONG PUSH", category: "ENDURANCE HONEY", line: "Fast-digesting honey carbs for past the hour mark. Stim-free." },
    chips: ["12 sachets", "22 g each", "Stim-free"],
    spec: "22G · STIM-FREE",
    warning: null,
    faqs: [...common(), { q: "Is it stim-free?", a: "Yes. RED BURN has no caffeine." }],
  },
  creatine: {
    descriptor3: "Strength honey",
    stat: { value: "5", unit: "g", caption: "creatine per sachet" },
    stats: [
      { value: "5", unit: "g", caption: "creatine per sachet" },
      { value: "20", unit: "g", caption: "per sachet" },
      { value: "12", unit: "", caption: "sachets per box" },
      { value: "0", unit: "", caption: "scoops" },
    ],
    tagline: "STRENGTH HONEY",
    taglineShort: "STRENGTH HONEY",
    headline: "One sachet. Every day.",
    body: "Creatine helps your muscles make quick energy for short, hard efforts: heavy sets, sprints, jumps. Taken daily, it supports strength and power over time. 5 g per sachet. No scoop, no shaker, no clumps.",
    whyToday: "Creatine builds up in your muscles over a few weeks of daily use, so the best day to start is today.",
    takeWhen: ["Same time daily", "Training days", "Rest days"],
    benefits: [
      { title: "Fuel for short, hard efforts", text: "Heavy sets, sprints, jumps." },
      { title: "Daily is the whole point", text: "It builds up in your muscles over weeks, so the habit counts: 5 g, one sachet, every day." },
      { title: "No scoop. No shaker. No clumps.", text: "The dose is already measured." },
    ],
    compare: { old: "Scoop, shaker, water, washing up", now: "Rip, sip, go" },
    description: "5 g of creatine in every honey sachet. No scoop. No shaker. No clumps.",
    moment: { label: "EVERY DAY", category: "STRENGTH HONEY", line: "5 g of creatine in every sachet. No scoop. No shaker. No clumps." },
    chips: ["12 sachets", "20 g each", "5 g creatine", "Stim-free"],
    spec: "20G · 5 G CREATINE · STIM-FREE",
    warning: null,
    faqs: [...common(), { q: "Is it stim-free?", a: "Yes. CREATINE is stim-free." }],
  },
};

/**
 * The facts-only fallback (COPY_CLAIMS=off): what is on the pack and how it is used, nothing about what it does for you. The product names
 * (ENDURANCE HONEY, ENERGY HONEY, STRENGTH HONEY: descriptor3, tagline, taglineShort, moment category) are plain product-type names that match the
 * packaging, so they are the same in both modes and are inherited from PRODUCTS_ON.
 */
const PRODUCTS_OFF: Record<string, ProductCopy> = {
  gold: {
    ...PRODUCTS_ON.gold,
    body: "150 mg caffeine and L-theanine in vanilla honey. Rip it open in the car park.",
    benefits: [
      { title: "150 mg caffeine with L-theanine", text: "In every sachet, in vanilla honey." },
      { title: "100% real honey", text: "Smooth vanilla, made with 100% real honey." },
      { title: "Nothing to mix", text: "No powder, no shaker, no waiting: tear, sip, go." },
    ],
    description: "150 mg caffeine and L-theanine in vanilla honey.",
    moment: { label: "BEFORE THE WORK", category: "ENERGY HONEY", line: "150 mg caffeine and L-theanine in vanilla honey. Rip it open in the car park." },
  },
  "red-burn": {
    ...PRODUCTS_ON["red-burn"],
    body: "Stim-free beetroot honey. No caffeine. No mixing.",
    benefits: [
      { title: "Beetroot honey", text: "Made with 100% real honey. 22 g per sachet." },
      { title: "Stim-free", text: "No caffeine, so it fits any time of day." },
      { title: "Nothing to mix, nothing to carry but the sachet", text: "Tear it, take it, keep going." },
    ],
    description: "Stim-free beetroot honey.",
    moment: { label: "THE LONG PUSH", category: "ENDURANCE HONEY", line: "Stim-free beetroot honey. No caffeine. No mixing." },
  },
  creatine: {
    ...PRODUCTS_ON.creatine,
    body: "5 g of creatine per sachet. No scoop. No shaker. No clumps.",
    whyToday: "One sachet. Every day. Start today.",
    benefits: [
      { title: "5 g of creatine per sachet", text: "Made with 100% real honey." },
      { title: "One sachet, every day", text: "The same simple routine each day." },
      { title: "No scoop. No shaker. No clumps.", text: "The dose is already measured." },
    ],
    description: "5 g of creatine per sachet. No scoop. No shaker. No clumps.",
    moment: { label: "EVERY DAY", category: "STRENGTH HONEY", line: "5 g of creatine per sachet. No scoop. No shaker. No clumps." },
  },
};

/** "ENERGY HONEY" -> "Energy honey" (for titles and descriptions). */
export const sentence = (s: string) => s.charAt(0) + s.slice(1).toLowerCase();

export const PRODUCT_COPY_ON = PRODUCTS_ON;
export const PRODUCT_COPY_OFF = PRODUCTS_OFF;
/** The copy of one product in the current (or the given) mode; undefined for products added later (they keep what they have). */
export const productCopy = (slug: string, claims: boolean = claimsOn()): ProductCopy | undefined => (claims ? PRODUCTS_ON : PRODUCTS_OFF)[slug];

/** The previous placeholder wording stored in older databases: matched exactly so edited content is never overwritten. */
export const LEGACY_HERO_SUBS = [
  "Honey-powered sachets for people who train. Rip. Sip. Go.",
  "Real honey energy in a sachet. Rip. Sip. Go. No mixing, no bottle, no mess.",
];
/** True for the FAQ seeded by earlier versions of this file (never for one the team has edited). */
export const isLegacyFaq = (items: Qa[] | undefined): boolean =>
  !!items?.length &&
  (items[0].q === "What's in it?" ||
    (items[0].q === "Do I need water with it?" && items[1]?.a === "Yes. MIEL+ is halal certified.") ||
    // the six-question default of the previous messaging pass
    (items.length === 6 && items[0].q === "Is it halal certified?" && items[4]?.q === "Do you deliver in Lebanon?" && items[5]?.q === "Who should check with a doctor first?"));

/** The ONE JOB of each block (the Purpose column of docs/COPY.md). Keep the intent when editing the words. */
export const JOBS = {
  whatsappUpdates: "The message the team opens on WhatsApp for a status change: first name, order number, tracking link. Nothing is sent automatically.",
  order: "Celebrate the order, say what happens next, then offer WhatsApp or more shopping. No claims.",
  hero: "Say what it is and who it is for in 3 seconds, then one button.",
  ticker: "The true facts that make it feel safe to tap, always moving.",
  announcement: "The three confirmed facts, always the same. No offer, no countdown.",
  nav: "The places a visitor goes (SHOP THE LINEUP, FAQ, BECOME AN AMBASSADOR) and the product cards.",
  collection: "Show every product in one short page: one line of context, the confirmed facts, the cards.",
  homeCompare: "Factual, non-disparaging attributes of product types. Every row needs owner approval.",
  miniBar: "Keep buying one tap after the lineup scrolls away (phones).",
  closing: "Mirror the hero: one last clear action.",
  footer: "The slogan, the ways to reach us, where to follow.",
  finalCta: "One last clear action.",
  homeFaq: "Remove the last doubts about delivery and the basics.",
  headline: "Create desire by saying what the product does for them.",
  whyToday: "A reason to act now without pressure (beside the price and the add-to-cart button).",
  takeWhen: "Make them picture the exact moment of use.",
  benefits: "Three reasons to believe it.",
  compare: "Show what they gain by switching (no brand names).",
  howTo: "Make it feel effortless: three verbs, one line each.",
  getIt: "Make the value clear and soften the price.",
  faq: "Remove the last doubts.",
  stickyBar: "Make buying one tap on a phone (shows the price).",
  heroPill: "Where other sites show ratings, two confirmed facts. Never a rating, a sales count or an athlete count.",
  lineup: "Three ways to fuel side by side, with the price and ADD TO CART in reach.",
  blocks: "One full-bleed colour block per product: a huge descriptor and four confirmed callouts.",
  ingredients: "Show what goes in, as photos. Only confirmed ingredients.",
  whenToUse: "Let the visitor spot their moment and go to the right product.",
  honey: "A calm pause: honey is the base (headline needs owner approval).",
  proof: "Real words, faces and names, only when they exist. Never placeholders.",
} as const;

/** Hero sublines the app itself wrote (earlier versions and both modes): a stored hero with one of these is not an edit by the team, so the current mode's wording is used. */
export const isDefaultHeroSub = (sub: unknown): boolean => typeof sub === "string" && [...LEGACY_HERO_SUBS, ON.hero.sub, OFF.hero.sub].includes(sub);
