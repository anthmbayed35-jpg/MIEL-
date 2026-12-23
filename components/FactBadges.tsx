import { Reveal } from "./Reveal";

/** One stroke style for all four: 24x24, 1.6 wide, round caps, in the current colour (acid). Drawn here; no certification body's mark. */
function Icon({ children }: { children: React.ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden focusable="false">
      {children}
    </svg>
  );
}

// in the order of copy().lineup.badges: 12 sachets, no mixing, halal certified, pocket-size
const ICONS = [
  // three sachets stacked: a sealed top seam on each
  <Icon key="sachets">
    <path d="M9.5 3.5h9v12h-2M7 6h9v12h-2" />
    <rect x="4.500" y="8.500" width="9" height="12" rx="1" />
    <path d="M4.5 11.5h9" />
  </Icon>,
  // a shaker bottle, struck through
  <Icon key="no-mixing">
    <path d="M9.5 2.5h5v2.500h-5zM7.500 5h9v3h-9zM8 8l1 12a1.500 1.500 0 0 0 1.500 1.400h3A1.500 1.500 0 0 0 15 20l1-12M8.600 13h3" />
    <path d="M4 4l16 16" />
  </Icon>,
  // a plain scalloped seal with a check
  <Icon key="seal">
    <path d="M12 2.500l2.200 1.700 2.800-.200 1 2.600 2.400 1.500-.700 2.700.700 2.700-2.400 1.500-1 2.600-2.800-.200L12 21.500l-2.200-1.700-2.800.200-1-2.600-2.400-1.500.700-2.700-.700-2.700 2.400-1.500 1-2.600 2.800.200z" />
    <path d="M8.300 12.200l2.600 2.600 4.800-5.200" />
  </Icon>,
  // a trouser pocket (stitched, pointed) with a sachet sticking out of it
  <Icon key="pocket">
    <path d="M8.500 10V3l1.200.800L10.900 3l1.100.800L13.100 3l1.200.800L15.500 3v7" />
    <path d="M8.500 6h7" />
    <path d="M4 10h16v7l-8 5-8-5z" />
    <path d="M6.500 12.500v3.200l5.500 3.400 5.500-3.400v-3.200" strokeDasharray="1.600 1.800" />
  </Icon>,
];

/** The four confirmed facts: a circle with an icon, the label under it (never inside), in one row with a line behind the circles. */
export function FactBadges({ labels }: { labels: readonly string[] }) {
  return (
    <ul className="fact-badges" aria-label="Facts">
      {labels.map((label, i) => (
        <Reveal as="li" key={label} delay={i * 90} className="fact-badge">
          <span className="fact-circle">{ICONS[i % ICONS.length]}</span>
          <span className="fact-label">
            {label.split(" ").map((word, n) => (
              <span key={word}>
                {n > 0 && " "}
                <span className="whitespace-nowrap">{word}</span>
              </span>
            ))}
          </span>
        </Reveal>
      ))}
    </ul>
  );
}
