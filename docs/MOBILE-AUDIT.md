# Mobile audit

Storefront and admin, audited in a real browser on a production build with seeded data. The audit is a permanent test suite: `npm run test:mobile` (360x640, 390x844, 768x1024), `npm run test:mobile:full` (adds 375x667, 412x915 and the 1440x900 regression width), `npm run test:mobile:engines` (WebKit and Firefox, see the limits below). It runs inside the normal `npm run test:e2e` / `npm run verify`, so a change that breaks mobile fails the build. The code is `tests/support/mobile-audit.ts` (the rules), `tests/support/pages-inventory.ts` (the page inventory, built from the `app/` directory and the database, never a hand-kept list) and `tests/e2e/mobile.spec.ts`.

## What is checked (every page, every state, every viewport)

| Rule | Limit |
|---|---|
| Horizontal overflow | the document, any element past the screen edge, and any element sticking out of a box that clips it (cards, the admin root). Only real scrollers (overflow auto or scroll: carousels, the order status tabs, wide tables) may hold wider content. |
| Viewport meta | present, `width=device-width`, zoom never blocked (`user-scalable=no` and `maximum-scale=1` fail) |
| Form fields | 16px or larger (iOS zooms the page into smaller ones) |
| Compact storefront (up to 480px) | labels may be 12px and tap targets 44px (see Phone scale below); everywhere else 13px and 48px |
| Running text | 16px or larger with line-height 1.4 or more (paragraph-length text, not headings); any text 13px or larger; mono labels 13px or larger |
| Tap targets (below 1024px) | 48x48px, and 8px between neighbours; inline links inside a sentence are exempt (WCAG) |
| Fixed bars | never cover the last content of a page |
| Truncated text | text cut with an ellipsis must have a title or label |
| Images | `alt` present, none broken |
| Errors | no console error or warning, no failed request, no 4xx/5xx, no uncaught error, no hydration warning |
| Layout shift | CLS 0.05 or less on page load |
| axe-core | no critical or serious violation (WCAG 2 A and AA, includes colour contrast) |

States audited besides the plain page: header menu open, cart drawer empty and with an item, sticky buy bar, checkout empty submit (validation errors) and with very long names, ambassadors form validation, 404, order confirmation, maintenance page (503), admin sign-in pages, admin More sheet, notifications and search open, admin forms with validation errors, long customer names.

## Phone scale (storefront, screens up to 480px)

This replaces the earlier, larger mobile sizes. Real sizes are reduced: no CSS zoom, no transform scale, no fixed viewport width, pinch zoom is never blocked (`width=device-width, initial-scale=1`). Desktop, tablet and admin are unchanged. The rules are the PHONE SCALE block at the end of `app/globals.css` (scoped to `[data-store]`) and the `phone:` Tailwind variant in the components. Guarded by `tests/e2e/phone-scale.spec.ts`.

| What | Size |
|---|---|
| Page headlines | 32 to 38px |
| Section titles | 26 to 30px (words never break or touch the edge) |
| Card titles | 22 to 24px |
| Prices | 22px |
| Body | 16px |
| Mono labels | 12px or more |
| Section padding | 40 to 44px |
| Card padding, side margins | 16px |
| Gaps | 12 to 16px |
| Header / announcement strip | 52px / 34px |
| Buttons | 48px tall; no tap target under 44px |
| Homepage product card | 78% of the screen width, the next one peeks |
| Product page photo | at most 55% of the screen height |

The hero picture is not cropped or resized by these rules.

## Page inventory

Storefront: `/`, `/products`, `/products/[slug]` (each product), `/checkout`, `/order/[token]` (confirmation and tracking), `/ambassadors`, `/credits`, `/policies/[slug]`, 404, `/maintenance`, `/ambassador/login`.
Admin: login, forgot, set-password (invalid link), dashboard, orders (list, filters, detail, new), print (packing slip and invoice), products (list, new, editor), inventory, customers (list, detail), analytics, marketing (overview, content, discounts), ambassadors (overview, list, detail, new, applications, payouts, kits, missions, content, reports, settings), settings (store, shipping, team, activity, locations, unlisted areas), account/security, storefront hero slideshow editor.

Audited at 360, 390 and 768 (207 states per run; 413 in the full six-viewport run):

| Page | States |
|---|---|
| `/` | default, menu open, empty cart drawer open |
| `/products` | default |
| `/products/red-burn` | default, scrolled (sticky buy bar), cart drawer with an item |
| `/products/gold`, `/products/creatine` | default |
| `/checkout` | form, validation errors, long names |
| `/ambassadors` | default, validation errors |
| `/credits`, `/policies/shipping`, `/order/:token`, `/ambassador/login` | default |
| `/does-not-exist` | 404 |
| `/maintenance` (SITE_MODE=maintenance server) | default |
| `/admin/login`, `/admin/forgot` | signed out |
| `/admin/set-password?token=invalid` | invalid link |
| `/admin` | default, More sheet open, notifications open, search open |
| `/admin/account`, `/admin/analytics`, `/admin/inventory`, `/admin/marketing`, `/admin/marketing/content`, `/admin/marketing/discounts` | default |
| `/admin/affiliates` and its 11 sub-pages (detail, applications, content, kits, list, missions, new, payouts, reports, settings) | default |
| `/admin/customers`, `/admin/customers/:id` | default, long name |
| `/admin/orders`, `/admin/orders/:id`, filtered lists | default |
| `/admin/orders/new`, `/admin/products/new` | default, validation errors |
| `/admin/products`, `/admin/products/:id` | default |
| `/admin/print` (packing slip, invoice) | default |
| `/admin/settings`, `activity`, `locations`, `locations/unlisted`, `shipping`, `team` | default |
| `/admin/storefront/hero` | default, hero editor |

### Routes that exist but are not in the automated audit

| Route | Why |
|---|---|
| `/admin/mfa`, `/admin/change-password` | reachable only in the middle of a sign-in with a pending 2FA or temporary password; covered by `admin-security.spec.ts` and `add-member.spec.ts`, but not audited for mobile layout. Needs a manual phone check. |
| `/admin/set-password` with a valid token | one-time token flow; the invalid-link state is audited, the form state is not. |
| `/ambassador/*` portal (home, link, sales, payouts, missions, kit, resources, leaderboard, news, profile, terms, set-password) | needs an ambassador session; not in this suite yet. It is the main phone surface for ambassadors, so it is the first thing to add. |
| `/partner/[token]`, `/ambassadors/terms` | `/partner/[token]` only redirects to the ambassador login; terms is a text page. |
| `/admin/storefront` | redirects to the hero editor. |
| Real error page | cannot be triggered on demand; the 404 page is audited. |
| Arabic / RTL | the storefront is English only (CLAUDE.md). The admin shows Arabic place names (locations page, long and mixed text) and is audited with them. |

## Before and after

First full run on the code as it was (413 audited page states over 6 viewports) against the final run.

| Category | Before | After |
|---|---|---|
| Tap targets under 8px apart | 1138 | 0 |
| Tap targets under 48px | 726 | 0 |
| Overlapping tap targets | 644 | 0 |
| Running text under 16px | 256 | 0 |
| axe serious violations (colour contrast, list and definition-list markup, accessible name) | 176 | 0 |
| Mono labels under 13px | 93 | 0 |
| Text under 13px | 60 | 0 |
| Form fields under 16px | 18 | 0 |
| Line-height under 1.4 | 8 | 0 |
| Layout shift over 0.05 | 2 | 0 |
| Console errors, failed requests, broken images, missing alt, zoom blocked, fixed bar covering content | 0 | 0 |
| **Total** | **3127** | **0** |

(The "before" total also contained 6 findings caused by the test data, a dynamic admin page with no row; the inventory now fills it.)

### Overflow found after the first review of the screenshots

The first version of the overflow rule excused anything inside the admin's `overflow-x-clip` wrapper, so content that was cut off at the screen edge was not reported. A 390px screenshot of the orders list showed the filter fields running off the right side. The rule was tightened (clipped content now counts) and the audit was run again; it found 125 real defects at 360 to 768 px, all fixed:

- Responsive grids had no base column, so their widest child stretched them past the screen (orders filters, account page, order and product forms): every `grid ... md:grid-cols-N` now starts at `grid-cols-1`, and a CSS safety rule gives any untemplated admin grid one shrinkable column.
- Period buttons (Day, Week, Month, Year) were wider than a 360px card: they wrap, and their padding is smaller.
- The alerts panel opened 60px off the left edge and ran under the bottom tab bar on a short screen: on phones it spans the header width, scrolls inside the screen and is opaque (it was translucent over bright content, a contrast failure).
- The product editor's save bar was wider than the screen; the inventory table at 768px was clipped (now scrolls); long buttons (`Set up two-factor authentication`, `Sync products from config`) and status pills (`Temporary password pending`) now wrap; the team page and affiliate leaderboard rows can shrink.
- With realistic data (the full e2e run has dozens of orders and ambassadors): stacked list rows had 0 to 4px between them, a truncated customer name had no title, the cancelled status pill and the activity log had too little contrast or size.

### What changed

- Muted text colour `#8a857d` to `#aaa59d`: it was 4.4:1 on the base colour and 3.3:1 on the admin cards, now at least 4.8:1 on the lightest panel (WCAG AA).
- `.link` and `.btn-ghost` are 48px tall (links also 48 wide); footer list items 8px apart; gallery dots and slideshow dots 48x48 with a gap; admin bottom tabs, period buttons, quantity steppers, district list and menu links have 8px gaps; back links and table links are 48px; on tablets (below 1024px) every `pill-btn` is 48px (the 40px desktop size starts at 1024px).
- All form fields and long text 16px (admin text below 16px is raised on phones and tablets by one rule in `globals.css`); slide text, cart note, disclaimer and chips raised; table headers and status pills 13px.
- Lineup carousel is a real list (no `role="group"` on the `ul`), the order summary uses real `dt`/`dd`, the add-to-cart label starts with its visible text.
- `.btn-block` no longer inherits the 240px minimum width at 768px (the three ADD TO CART buttons overlapped their cards).
- The admin bottom bar is more opaque so the tab labels stay readable over bright content.
- No pinch-zoom blockers existed (the viewport meta is the Next.js default); reduced motion is unchanged.

## Cross-browser

| Engine | Result |
|---|---|
| Chromium (Edge) | all pages and states, 6 viewports (413 states), 0 findings; the full `npm run test:e2e` passes (318 tests) |
| WebKit (Safari / iOS engine) | storefront audited at 360, 390 and 768: passes. The admin sign-in did not complete in WebKit over plain `http://localhost` in this setup (the test hung until the timeout), so the admin is skipped for WebKit (`mobile.spec.ts`). Not yet understood; likely a cookie or secure-context difference of the test server, not of the app on https. |
| Firefox | the Playwright Firefox build would not start on this Windows machine (`spawn UNKNOWN`), so nothing was audited. |

## Known limits (not hidden)

- The ambassador portal, the 2FA enrolment page and the valid-token set-password form are not audited (above).
- `/admin/print` (packing slip and invoice) is a paper document: text-size rules are not applied to it.
- Layout shift is measured on page load only; a state change after a click (for example validation messages appearing) is a response to the user and is not counted.
- Tap-size and spacing rules apply below 1024px (touch widths); at 1440px the admin keeps its 40px desktop controls.
- Performance on a throttled phone (LCP, JS size) is covered by the existing `aa-media-real.spec.ts` (LCP under 1.5 s on the emulated profile) and `design.spec.ts`; this suite does not add a JS-size budget.
- The audit cannot see how the on-screen keyboard covers inputs, `100svh` behaviour with a moving address bar, or the real notch and home-bar insets. The bottom bars use `env(safe-area-inset-bottom)`.

## Needs a real phone

1. iOS Safari: checkout form (focus each field, check no zoom and that the keyboard does not hide the PLACE ORDER button), the cart drawer, the hero slideshow swipe and its pause button, and backdrop blur on the header, sticky bars and admin tab bar.
2. Android Chrome: same flows; the pull-to-refresh inside the cart drawer and the checkout location selectors.
3. Notch and home-bar devices: the sticky buy bar, the mini cart bar and the admin bottom tabs sit above the home indicator.
4. Keyboard behaviour in the admin: long forms (product editor, order entry, hero editor) with the keyboard open, and the sticky save buttons.
5. Real network speed: first load of the home page and admin dashboard on 4G.
6. Admin sign-in on Safari (cookie behaviour on https) and the 2FA screens.

## Screenshots at 390px

`qa-screenshots/mobile/before` and `qa-screenshots/mobile/after` (git-ignored): homepage, product page, checkout, admin dashboard, orders list, order detail, product editor, ambassadors page and the hero slideshow editor. Taken with `MOBILE_SHOTS_DIR=before|after npx playwright test mobile-shots`.
