import { copy } from "@/config/copy";

/**
 * JOB: say the three confirmed facts, once, above the header. 40px high (34px on phones), never dismissible, no countdown, no offer.
 * On a narrow phone the text wraps to two short lines inside that height.
 */
export function AnnouncementStrip() {
  return (
    <aside data-announcement-strip aria-label="Announcement" className="relative z-30 flex h-10 phone:h-[34px] items-center justify-center overflow-hidden border-b border-white/10 bg-[#2d2924] px-3 text-center">
      {/* a slow loop when animations are full: the second copy is drawn by CSS, so the text is in the page once */}
      <p className="strip-run mono !text-[13px] phone:!text-[12px] !leading-[1.2] !tracking-[0.1em] !text-fg" data-text={copy().announcement}>
        <span>{copy().announcement}</span>
      </p>
    </aside>
  );
}
