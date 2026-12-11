"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { ipFromHeaders } from "@/lib/client-ip";
import { normalizeLebanesePhone } from "@/lib/phone";
import { saveContactMessage } from "@/lib/policies";
import { rateLimit } from "@/lib/rate-limit";
import { stripHtml } from "@/lib/policy-text";

export type ContactState = { ok?: string; error?: string; name?: string; phone?: string; message?: string } | null;

/**
 * The contact form: name, phone and message are saved for the team (Admin > Policies > Messages). Nothing is emailed. Rate limited per IP, a hidden field
 * catches simple bots, and every field is length limited and stripped of tags. Open in maintenance mode too (it only stores a message).
 */
export async function submitContact(_prev: ContactState, fd: FormData): Promise<ContactState> {
  const typed = { name: String(fd.get("name") ?? "").slice(0, 80), phone: String(fd.get("phone") ?? "").slice(0, 30), message: String(fd.get("message") ?? "").slice(0, 2000) };
  if (String(fd.get("website") ?? "").trim()) return { ok: "Thank you. We got your message." }; // a bot filled the hidden field: pretend it worked
  const ip = ipFromHeaders(await headers());
  if (!rateLimit(`contact:${ip}`, 5, 10 * 60_000) || !rateLimit(`contact-day:${ip}`, 20, 24 * 60 * 60_000)) return { error: "Too many messages. Please wait a few minutes, or message us on WhatsApp.", ...typed };
  const name = stripHtml(typed.name).replace(/\s+/g, " ").trim();
  const message = stripHtml(typed.message).trim();
  const rawPhone = typed.phone.trim();
  const phone = rawPhone ? normalizeLebanesePhone(rawPhone) : "";
  if (name.length < 2) return { error: "Please enter your name.", ...typed };
  if (rawPhone && !phone) return { error: "That phone number does not look right. Use a Lebanese number, for example 03 123 456.", ...typed };
  if (message.length < 5) return { error: "Please write your message.", ...typed };
  saveContactMessage({ name, phone: phone ?? "", message });
  revalidatePath("/admin/policies/messages");
  return { ok: "Thank you. We got your message and will reply as soon as we can." };
}
