"use client";

import { useState } from "react";
import { TrustLine } from "@/components/product/TrustLine";

/** Three text fields with a live preview of the trust line (on the dark storefront colour). */
export function TrustLineEditor({ initial, max }: { initial: string[]; max: number }) {
  const [v, setV] = useState(initial);
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <div className="space-y-3">
        {v.map((t, i) => (
          <label key={i} className="block">
            <span className="a-label">Phrase {i + 1}</span>
            <input name={`trust${i + 1}`} value={t} maxLength={max} onChange={(e) => setV(v.map((x, j) => (j === i ? e.target.value : x)))} className="a-input" />
          </label>
        ))}
        <p className="text-[13px] text-muted">Sentence case, up to {max} characters each (no capitals lock: the text is stored exactly as typed and shown as typed).</p>
      </div>
      <div>
        <p className="a-label">Live preview (390px wide, dark storefront)</p>
        <div className="mt-2 w-full max-w-[390px] rounded-2xl bg-[#23201C] px-5 py-6" data-testid="trust-preview">
          <div className="btn !w-full !min-w-0 pointer-events-none" aria-hidden="true">ADD TO CART · $30</div>
          <TrustLine items={v.map((t) => t.trim() || "…")} />
        </div>
      </div>
    </div>
  );
}
