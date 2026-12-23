"use client";
import { Mail, MessageCircle } from "lucide-react";
import { mailtoUrl, phoneDigits, whatsappUrl } from "@/lib/send";
import { cx } from "./ui";

export const linkButton = (size: "sm" | "md" = "sm") => cx("inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-line bg-white font-medium whitespace-nowrap hover:bg-soft", size === "sm" ? "min-h-8 px-2.5 text-[13px]" : "min-h-10 px-4");

/** Opens the recruiter's own mail or chat app with the message filled in. The app itself never sends anything. */
export function SendLinks({ email, phone, subject, body, size = "sm" }: { email: string; phone: string; subject: string; body: string; size?: "sm" | "md" }) {
  return <>
    <a className={linkButton(size)} href={mailtoUrl(email, subject, body)} title={email ? `To ${email}` : "No email is saved, so add the address in your mail app"}><Mail size={15} />Open in Email</a>
    <a className={linkButton(size)} href={whatsappUrl(phone, body)} target="_blank" rel="noreferrer" title={phoneDigits(phone) ? `To +${phoneDigits(phone)}` : "No phone number is saved, so WhatsApp will ask who to send it to"}><MessageCircle size={15} />Open in WhatsApp</a>
  </>;
}
