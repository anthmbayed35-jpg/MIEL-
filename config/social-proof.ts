/**
 * SOCIAL PROOF: real entries only. Every list ships EMPTY, so the six sections (expert quote, reviews, athlete videos, customer photos,
 * "trusted by" and the founder block) are hidden and, even if you enable them in config/homepage.ts, stay hidden until something real is here.
 *
 * RULES: nothing invented. No fake ratings, review counts, sales numbers, press logos, athlete names or customer photos. An entry needs
 * `approved: true` (written permission from the person) to show. Reviews and customer photos can ALSO come from the admin (approved
 * testimonials, and the `gallery` content record), see lib/catalog.ts.
 *
 * Media files live in /public/media/proof/ (served like the other media: see app/media/[...path]/route.ts and docs/MEDIA.md).
 */
export type ExpertQuote = { quote: string; name: string; role: string; image?: string; approved: boolean };
export type AthleteVideo = { id: string; name: string; sport?: string; video: string; poster: string; approved: boolean };
export type TrustedBy = { id: string; name: string; logo?: string; approved: boolean };
export type Founder = { name: string; text: string; video?: string; poster?: string; approved: boolean };

export const SOCIAL_PROOF: {
  expert: ExpertQuote | null;
  athletes: AthleteVideo[];
  trustedBy: TrustedBy[];
  founder: Founder | null;
} = {
  expert: null,
  athletes: [],
  trustedBy: [],
  founder: null,
};

/** What is real and approved right now (the page renders only these). */
export function approvedProof(p: typeof SOCIAL_PROOF = SOCIAL_PROOF) {
  return {
    expert: p.expert && p.expert.approved && p.expert.quote.trim() && p.expert.name.trim() ? p.expert : null,
    athletes: p.athletes.filter((a) => a.approved && a.video && a.poster && a.name.trim()),
    trustedBy: p.trustedBy.filter((t) => t.approved && t.name.trim()),
    founder: p.founder && p.founder.approved && p.founder.name.trim() && p.founder.text.trim() ? p.founder : null,
  };
}
