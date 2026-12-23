/** Digits only, with India's country code when the number has none, as wa.me needs. */
export function phoneDigits(phone: string): string {
  const d = phone.replace(/\D/g, "").replace(/^00/, "");
  if (/^[6-9]\d{9}$/.test(d)) return `91${d}`;
  return /^0[6-9]\d{9}$/.test(d) ? `91${d.slice(1)}` : d;
}
/** Mail apps need CRLF line breaks and %20 for spaces, which URLSearchParams would write as "+". */
export function mailtoUrl(to: string, subject: string, body: string): string {
  const q = [subject && `subject=${encodeURIComponent(subject)}`, `body=${encodeURIComponent(body.replace(/\r?\n/g, "\r\n"))}`].filter(Boolean).join("&");
  return `mailto:${encodeURIComponent(to.trim()).replace(/%40/g, "@")}?${q}`;
}
export const whatsappUrl = (phone: string, text: string) => `https://wa.me/${phoneDigits(phone)}?text=${encodeURIComponent(text)}`;
