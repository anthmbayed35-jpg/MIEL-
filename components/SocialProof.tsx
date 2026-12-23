import type { GalleryItem, Testimonial } from "@/config/content";
import { copy } from "@/config/copy";
import type { AthleteVideo, ExpertQuote, Founder, TrustedBy } from "@/config/social-proof";
import { Blobs } from "./Blobs";
import { Photo } from "./Photo";
import { Reveal } from "./Reveal";
import { StoryPlayer } from "./StoryPlayer";

/**
 * SOCIAL PROOF. Six components, built and wired but SHIPPED DISABLED (config/homepage.ts) and hidden until real, approved entries exist
 * (config/social-proof.ts, approved reviews and photos from the admin). Each returns null when it has nothing real, so a section is never
 * rendered empty and never holds a placeholder. Nothing here invents a rating, a count, a name or a photo.
 */
const wrap = "mx-auto max-w-[1280px] px-5 phone:px-4 md:px-8";

function Shell({ id, kicker, title1, title2, children, panel = false }: { id: string; kicker: string; title1?: string; title2?: string; children: React.ReactNode; panel?: boolean }) {
  return (
    <section id={id} className={`${panel ? "panel panel-edge " : ""}relative isolate scroll-mt-4 overflow-x-clip`}>
      <Blobs spots={[{ x: "60%", y: "-10%" }]} />
      <div className={`${wrap} py-14 phone:py-11 md:py-24`}>
        <Reveal>
          <p className="eyebrow mb-3">{kicker}</p>
          {title1 && (
            <h2 className="display h-section mb-8 phone:mb-6 md:mb-12">
              {title1} <span className="accent">{title2}</span>
            </h2>
          )}
        </Reveal>
        {children}
      </div>
    </section>
  );
}

/** (a) Backed by: one quote from a named expert. */
export function ExpertSection({ expert }: { expert: ExpertQuote | null }) {
  if (!expert) return null;
  return (
    <Shell id="expert" kicker={copy().proof.expert} panel>
      <figure className="mx-auto max-w-3xl text-center">
        <blockquote className="display text-[clamp(1.5rem,1rem+2.5vw,2.75rem)] leading-tight">&ldquo;{expert.quote}&rdquo;</blockquote>
        <figcaption className="mono mt-6 !text-body">{expert.name} · {expert.role}</figcaption>
      </figure>
    </Shell>
  );
}

/** (b) Review cards. Stars only for a real rating the customer gave. */
export function ReviewsSection({ reviews }: { reviews: Testimonial[] }) {
  if (!reviews.length) return null;
  const p = copy().proof.reviews;
  return (
    <Shell id="reviews" kicker={p.kicker} title1={p.title1} title2={p.title2}>
      <ul className="no-scrollbar -mx-5 phone:-mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-5 phone:px-4 pb-2 md:mx-0 md:px-0 lg:grid lg:grid-cols-3 lg:overflow-visible">
        {reviews.slice(0, 9).map((t) => (
          <li key={t.id} className="glass w-[84%] shrink-0 snap-center p-5 phone:p-4 md:w-[46%] md:p-8 lg:w-auto">
            {t.rating > 0 && <p aria-label={`${t.rating} out of 5 stars`} className="accent text-[18px] tracking-widest">{"★".repeat(t.rating)}{"☆".repeat(5 - t.rating)}</p>}
            <p className="body-lg mt-3 !text-fg">&ldquo;{t.text}&rdquo;</p>
            <p className="mono mt-4 !text-body">{t.name}</p>
          </li>
        ))}
      </ul>
    </Shell>
  );
}

/** (c) Athlete video grid: each plays on demand. */
export function AthletesSection({ athletes }: { athletes: AthleteVideo[] }) {
  if (!athletes.length) return null;
  const p = copy().proof.athletes;
  return (
    <Shell id="athletes" kicker={p.kicker} title1={p.title1} title2={p.title2} panel>
      <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {athletes.slice(0, 6).map((a) => (
          <li key={a.id}>
            <StoryPlayer mp4={a.video} poster={a.poster} label={`${p.play} ${a.name}`} />
            <p className="display mt-3 text-[18px]">{a.name}</p>
            {a.sport && <p className="mono !text-body">{a.sport}</p>}
          </li>
        ))}
      </ul>
    </Shell>
  );
}

/** (d) FUELED BY YOU: approved customer photos. */
export function GallerySection({ gallery }: { gallery: GalleryItem[] }) {
  if (!gallery.length) return null;
  const p = copy().proof.gallery;
  return (
    <Shell id="gallery" kicker={p.kicker} title1={p.title1} title2={p.title2}>
      <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
        {gallery.slice(0, 12).map((g) => (
          <li key={g.id} className="relative aspect-[4/5] overflow-hidden rounded-2xl border border-white/10">
            <Photo src={g.src} alt={g.alt} sizes="(min-width: 1024px) 300px, 50vw" className="h-full w-full" />
            {g.credit && <span className="mono absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-2 !text-[13px] !text-fg">{g.credit}</span>}
          </li>
        ))}
      </ul>
    </Shell>
  );
}

/** (e) TRUSTED BY: a carousel of the clubs and gyms that agreed to be named. */
export function TrustedSection({ items }: { items: TrustedBy[] }) {
  if (!items.length) return null;
  const p = copy().proof.trusted;
  return (
    <Shell id="trusted" kicker={p.kicker} panel>
      <ul className="no-scrollbar -mx-5 phone:-mx-4 flex snap-x gap-4 overflow-x-auto px-5 phone:px-4 md:mx-0 md:flex-wrap md:justify-center md:px-0" aria-label={`${p.title1} ${p.title2}`}>
        {items.map((t) => (
          <li key={t.id} className="glass-flat flex h-24 min-w-[160px] shrink-0 snap-center items-center justify-center px-6">
            {t.logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={t.logo} alt={t.name} loading="lazy" className="max-h-12 w-auto" />
            ) : (
              <span className="display text-[18px]">{t.name}</span>
            )}
          </li>
        ))}
      </ul>
    </Shell>
  );
}

/** (f) The founder block: HI, I'M <name>, with a video when there is one. */
export function FounderSection({ founder }: { founder: Founder | null }) {
  if (!founder) return null;
  const p = copy().proof.founder;
  return (
    <Shell id="founder" kicker={p.kicker}>
      <div className="grid items-center gap-8 phone:gap-4 lg:grid-cols-2 lg:gap-14">
        <div>
          <h2 className="display h-section">
            {p.hi} <span className="accent">{founder.name}</span>
          </h2>
          <p className="body-lg mt-5 max-w-xl">{founder.text}</p>
        </div>
        {founder.video && founder.poster && <StoryPlayer mp4={founder.video} poster={founder.poster} label={`${p.play} ${founder.name}`} />}
      </div>
    </Shell>
  );
}
