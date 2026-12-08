"use client";

import { logWhatsappUpdate } from "@/app/admin/(app)/orders/actions";

/** Opens WhatsApp with the update already written (wa.me). The admin taps send there; we only log that it was opened, in the order history. */
export function WhatsAppUpdateButton({ href, orderId, className = "pill-btn pill-glass", label = "Send WhatsApp update" }: { href: string; orderId: string; className?: string; label?: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={className}
      data-testid="wa-update"
      onClick={() => {
        void logWhatsappUpdate(orderId); // fire and forget: the link opens at once
      }}
    >
      {label}
    </a>
  );
}
