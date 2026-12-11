/**
 * The DRAFT text of the policy pages (plain English, short sentences, brand voice, no claims). They are inserted into the database ONCE per page (lib/policies.ts
 * `ensureDefaultPolicies`: only when the slug does not exist yet), marked "DRAFT: review before launch" for the admin, and edited in Admin > Policies.
 * Format: lib/policy-text.ts. {placeholders} come from Admin > Settings > Business details; a line whose placeholder is empty is simply not shown.
 * Facts here come only from the product records and docs/COPY.md. The caffeine warning wording must match the final packaging and the Ministry of Public Health guidance.
 */
export type PolicyDefault = { slug: string; title: string; body: string };

export const POLICY_DEFAULTS: PolicyDefault[] = [
  {
    slug: "shipping",
    title: "Shipping policy",
    body: `We deliver inside Lebanon. Here is how it works.

## Where we deliver
We deliver across Lebanon.
Areas we cover: {delivery_areas}.

## Delivery fee
Delivery costs {delivery_fee} per order.
You see the fee at checkout, before you place your order.

## How long it takes
Estimated delivery time: {delivery_time}.
We confirm your delivery details by phone or WhatsApp first.

## Payment: cash on delivery
We take cash on delivery only. You pay the courier in cash when your order arrives.
You can pay in US dollars or in Lebanese pounds.
Lebanese pound rate: {lbp_rate}.

## If we cannot reach you
We call you or message you on WhatsApp.
We try up to {delivery_attempts} times.
If we cannot reach you, or you refuse the delivery, we may cancel the order.

## Check your parcel
Please check the parcel when it arrives, before you pay the courier.
If something looks wrong, tell the courier and message us straight away.

## Missing or late order
Message us on WhatsApp with your order number (it looks like MP-1001). We will check it right away.
You can also follow your order on the [Track your order](/track) page.
WhatsApp: {whatsapp}
Phone: {contact_phone}
Email: {contact_email}
`,
  },
  {
    slug: "returns",
    title: "Returns & refunds",
    body: `MIEL+ is food. This is how returns work.

## Our rule
Because this is food, we cannot take back opened or used products.

## Damaged, wrong or incomplete orders
If your order arrives damaged, wrong or incomplete, contact us within {return_window} of delivery.
Send a photo of the product and the box, and your order number.
We will replace it or refund it.

## Refunds
Orders are paid in cash on delivery. If we refund you, we do it by {refund_method}.

## How to start a request
Message us on WhatsApp with your order number and a photo. We reply as soon as we can.
WhatsApp: {whatsapp}
Email: {contact_email}
Phone: {contact_phone}
`,
  },
  {
    slug: "privacy",
    title: "Privacy policy",
    body: `We keep your data simple and we keep it safe. {business_name} runs this site.

## What we collect
- Your name, phone number and delivery address.
- What you ordered and when.
- Your email, only if you choose to give it.
- If you start checkout and do not finish, we may keep your name and phone number so we can follow up on WhatsApp.
- Simple visit counts, with no name attached.

## Why we collect it
To deliver your order, to confirm details with you, and to help you if something goes wrong.

## Who sees it
Only our team and the delivery partner who brings your order. We do not sell your data. We do not share it for advertising.

## How long we keep it
We keep order records for as long as we need them to run the business and to meet the law. After that we delete them or remove your details.

## Your order links are private
The tracking link and the QR code that come with your order are private to that order. Anyone who has the link can see your order, so share it with care. They show your first name, your items and your delivery area. They never show your street address or your full phone number.

## Cookies
We use a few cookies and browser storage so the site works: your cart, and your ambassador link if you came from one. See our [Cookies policy](/policies/cookies).

## Your rights
You can ask us what we hold about you, or ask us to correct or delete it. Message us and we will help.
Email: {contact_email}
WhatsApp: {whatsapp}
Phone: {contact_phone}
`,
  },
  {
    slug: "terms",
    title: "Terms of service",
    body: `These are the rules for ordering from {business_name}. Please read them before you order.

## Who we are
{business_name} sells honey sports-nutrition sachets in Lebanon.
Address: {business_address}
Email: {contact_email}
Phone: {contact_phone}

## Orders
When you place an order, you send us a request. We accept it when we confirm it with you by phone or WhatsApp.
Please give us a correct name, phone number and address.

## Prices and payment
Prices are in US dollars. We may change prices at any time. The price you see when you place your order is the price of that order.
You pay by cash on delivery. See our [Shipping policy](/policies/shipping).

## When we may cancel an order
We may cancel an order if a product is out of stock, if we cannot reach you, or if you refuse the delivery.

## Product information
We show the facts we have about each product. Please read the ingredients and the warnings on the box. See our [Health & safety](/policies/health-safety) page.

## Returns
See our [Returns & refunds](/policies/returns) page.

## Limit of our responsibility
We are responsible for what the law says we are responsible for, and no more. Nothing here removes rights you have under the law.

## Governing law
These terms follow the laws of Lebanon.

## Changes to these terms
We may update these terms. The date at the top shows the last update. The terms that apply to your order are the ones in force when you placed it.

## Contact
Questions? Message us.
WhatsApp: {whatsapp}
Email: {contact_email}
`,
  },
  {
    slug: "cookies",
    title: "Cookies policy",
    body: `A cookie is a small file a website saves in your browser. We use as few as we can.

## What we use
- **Your cart.** We save your cart in your browser so it is still there when you come back. The site needs this to work.
- **Your ambassador link.** If you arrive from an ambassador link, we remember the code for 30 days so the right person gets credit.
- **Order page memory.** After you order, your browser remembers that it already showed the order animation.
- **Staff sign-in.** Our team uses a sign-in cookie in the admin. Customers never get one.
- **Simple visit counts.** We count visits and cart steps with no name or phone attached.
- **Analytics.** If we turn on analytics or advertising tools, they may set their own cookies. We will list them here before we do.

## How to control them
You can block or delete cookies in your browser settings. If you block the cookies that the site needs, the cart may not work.

## Contact
Questions about cookies? Message us.
Email: {contact_email}
WhatsApp: {whatsapp}
`,
  },
  {
    slug: "health-safety",
    title: "Health & safety",
    body: `Please read this before you use our products. It helps you use them safely.

## Our products
- **GOLD** contains 150 mg of caffeine per sachet, with L-theanine.
- **RED BURN** is caffeine-free.
- **CREATINE** contains 5 g of creatine per sachet and is caffeine-free.

## Caffeine (GOLD)
GOLD is not recommended for children, for pregnant or breastfeeding women, or for people who are sensitive to caffeine.

## Honey
Honey is not for infants under 12 months.

## Allergies
Check the ingredients on the box before you use a product. If you have an allergy, do not use a product when you are not sure.

## Serving
Keep to the serving on the box. One sachet is one serving.

## Medical conditions
If you have a medical condition or you take medication, talk to your doctor before you use our products.

## Food supplements
Our products are food supplements. They are not intended to diagnose, treat, cure or prevent any disease.

## Questions
Message us if you need the full ingredient list.
WhatsApp: {whatsapp}
Email: {contact_email}
`,
  },
  {
    slug: "contact",
    title: "Contact",
    body: `Questions about an order, a flavour or delivery? Message us. We reply as soon as we can.

## Our details
**{business_name}**
{business_address}
Phone: {contact_phone}
Email: {contact_email}
Opening hours: {business_hours}

## Order help
Have your order number ready (it looks like MP-1001). You can follow your order on the [Track your order](/track) page.
`,
  },
];

/** The built-in pages in the order they are listed (the index, the footer and the sitemap). */
export const BUILTIN_SLUGS = POLICY_DEFAULTS.map((p) => p.slug);
