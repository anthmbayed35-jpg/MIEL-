"use client";

import { useActionState } from "react";
import { lookupTracking, type LookupState } from "@/app/actions/track";

/** The /track form: order number + phone. One generic error for any mismatch (see app/actions/track.ts). */
export function TrackLookupForm({ labels }: { labels: { orderNumber: string; phone: string; button: string } }) {
  const [state, action, pending] = useActionState<LookupState, FormData>(lookupTracking, null);
  return (
    <form action={action} className="glass mt-8 space-y-5 p-5 md:p-8" noValidate>
      <label className="block">
        <span className="mono mb-2 block">{labels.orderNumber}</span>
        <input name="order" inputMode="text" autoComplete="off" placeholder="MP-1001" defaultValue={state?.order ?? ""} maxLength={20} required className="min-h-14 w-full rounded-2xl border border-white/20 bg-white/5 px-4 text-[18px] text-fg" />
      </label>
      <label className="block">
        <span className="mono mb-2 block">{labels.phone}</span>
        <input name="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="03 123 456" defaultValue={state?.phone ?? ""} maxLength={30} required className="min-h-14 w-full rounded-2xl border border-white/20 bg-white/5 px-4 text-[18px] text-fg" />
      </label>
      <p role="alert" aria-live="polite" className="min-h-[1.5em] text-[17px] text-[#ff8aa0]" data-testid="track-error">
        {state?.error ?? ""}
      </p>
      <button type="submit" disabled={pending} className="btn btn-block">
        {labels.button}
      </button>
    </form>
  );
}
