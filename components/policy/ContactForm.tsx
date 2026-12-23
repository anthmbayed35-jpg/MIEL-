"use client";

import { useActionState } from "react";
import { submitContact, type ContactState } from "@/app/actions/contact";

/** The contact form: name, phone, message. Saved for the team; nothing is emailed. Keeps what was typed after an error. */
export function ContactForm() {
  const [state, action, pending] = useActionState<ContactState, FormData>(submitContact, null);
  const field = "min-h-14 w-full rounded-2xl border border-white/20 bg-white/5 px-4 text-[18px] text-fg";
  if (state?.ok) {
    return (
      <p role="status" className="glass mt-8 phone:mt-6 p-5 phone:p-4 text-[18px] text-fg" data-testid="contact-ok">
        {state.ok}
      </p>
    );
  }
  return (
    <form action={action} className="glass mt-8 phone:mt-6 space-y-5 phone:space-y-4 p-5 phone:p-4 md:p-8" noValidate data-testid="contact-form">
      <h2 className="display text-[22px]">Send us a message</h2>
      <label className="block">
        <span className="mono mb-2 block">NAME</span>
        <input name="name" autoComplete="name" defaultValue={state?.name ?? ""} maxLength={80} required className={field} />
      </label>
      <label className="block">
        <span className="mono mb-2 block">PHONE</span>
        <input name="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="03 123 456" defaultValue={state?.phone ?? ""} maxLength={30} className={field} />
      </label>
      <label className="block">
        <span className="mono mb-2 block">MESSAGE</span>
        <textarea name="message" rows={5} defaultValue={state?.message ?? ""} maxLength={2000} required className={`${field} py-3`} />
      </label>
      {/* a hidden field only bots fill in */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>
          Website
          <input name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      <p role="alert" aria-live="polite" className="min-h-[1.5em] text-[17px] text-[#ff8aa0]" data-testid="contact-error">
        {state?.error ?? ""}
      </p>
      <button type="submit" disabled={pending} className="btn btn-block">
        SEND MESSAGE
      </button>
    </form>
  );
}
