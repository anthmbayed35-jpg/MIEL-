/**
 * The trust line under ADD TO CART: the three confirmed facts on ONE centred line, separated by a small acid dot (a separate element, so the line wraps
 * cleanly). No boxes, no borders, no background. Each phrase is one unit (never broken inside); on a narrow column the third phrase moves to its own
 * line and its dot is dropped (container query in app/globals.css). Plain markup, so the admin editor shows the same thing as a live preview.
 * The words come from `getTrustLine()` (lib/trust-line.ts): Settings > Product page, or the default in config/copy.ts. Stored in sentence case.
 */
export function TrustLine({ items }: { items: string[] }) {
  return (
    <div className="trust-wrap mt-[14px]">
      <ul className="trust-line" aria-label="Why buy MIEL+">
        {items.map((t, i) => (
          <li key={i} className="trust-item">
            {i > 0 && <span className="trust-dot" aria-hidden="true" />}
            <span>{t}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
