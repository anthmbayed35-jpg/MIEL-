/** A heading that slides up out of a mask when its <Reveal> comes into view. Without motion it is just the text. */
export function Mask({ children }: { children: React.ReactNode }) {
  return (
    <span className="mask">
      <span className="mask-in">{children}</span>
    </span>
  );
}

// two identical halves, so sliding by 50% loops without a seam
const WAVE = "M0 10 C 60 10 70 18 100 18 S 140 10 200 10 S 300 4 360 8 S 440 22 470 14 S 520 10 600 10";
const DOUBLE = `${WAVE} C 660 10 670 18 700 18 S 740 10 800 10 S 900 4 960 8 S 1040 22 1070 14 S 1120 10 1200 10`;

/** A thin flowing-gold line between two sections. Decoration only; fixed height, so it never moves the page. */
export function HoneyLine() {
  return (
    <div aria-hidden className="honey-line" data-honey-line>
      <svg viewBox="0 0 1200 28" preserveAspectRatio="none" focusable="false">
        <path d={DOUBLE} />
      </svg>
    </div>
  );
}
