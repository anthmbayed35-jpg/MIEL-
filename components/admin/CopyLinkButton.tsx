"use client";

import { useState } from "react";

/** Copies a link to the clipboard (the admin order page: "Copy customer link"). Never shown in print. */
export function CopyLinkButton({ value, label = "Copy customer link", testId = "copy-customer-link" }: { value: string; label?: string; testId?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="pill-btn pill-glass no-print"
      data-testid={testId}
      data-link={value}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setDone(true);
          setTimeout(() => setDone(false), 2000);
        } catch {
          setDone(false);
          window.prompt("Copy this link:", value); // clipboard blocked: let them copy it by hand
        }
      }}
    >
      {done ? "Copied" : label}
    </button>
  );
}
