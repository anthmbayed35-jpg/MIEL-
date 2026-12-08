"use client";

import { useState } from "react";

/** Under TRACK YOUR ORDER on the confirmation screen: copy the tracking link, or open WhatsApp with a ready message (no number: the customer picks who gets it, for example themselves). */
export function TrackActions({ link, labels, shareHref }: { link: string; labels: { copy: string; copied: string; share: string }; shareHref: string }) {
  const [done, setDone] = useState(false);
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <button
        type="button"
        className="btn btn-ghost btn-block"
        data-testid="copy-tracking-link"
        data-link={link}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(link);
            setDone(true);
            setTimeout(() => setDone(false), 2000);
          } catch {
            window.prompt("Copy this link:", link); // clipboard blocked: let them copy it by hand
          }
        }}
      >
        {done ? labels.copied : labels.copy}
      </button>
      <a href={shareHref} target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-block" data-testid="share-tracking-link">
        {labels.share}
      </a>
    </div>
  );
}
