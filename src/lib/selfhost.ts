import { createHash, timingSafeEqual } from "node:crypto";

/**
 * True when the app runs as a production server outside Grok Build. There is no sign-in gate in
 * front of it there, so it must check a password itself or candidate data would be public.
 */
export const selfHosted = () => process.env.NODE_ENV === "production" && !process.env.CURSOR_APP_ID?.trim();

const digest = (s: string) => createHash("sha256").update(s).digest();
const same = (a: string, b: string) => timingSafeEqual(digest(a), digest(b));

export const selfHostUser = () => process.env.APP_USER?.trim() || "recruiter";

/** Returns a response that refuses the request, or null when it may continue. */
export function checkPassword(headers: Headers): Response | null {
  if (process.env.ALLOW_OPEN_ACCESS === "true") {
    return null;
  }
  const password = process.env.APP_PASSWORD ?? "";
  if (password.length < 12) {
    return new Response("TalentOS is locked. Set APP_PASSWORD (12 or more characters) in the server environment and restart.\n", { status: 503 });
  }
  const [scheme, value = ""] = (headers.get("authorization") ?? "").split(" ");
  if (/^basic$/i.test(scheme)) {
    const text = Buffer.from(value, "base64").toString("utf8");
    const at = text.indexOf(":");
    const user = same(text.slice(0, at), selfHostUser()), pass = same(text.slice(at + 1), password);
    if (at > 0 && user && pass) return null;
  }
  return new Response("Sign in to open TalentOS.\n", { status: 401, headers: { "www-authenticate": 'Basic realm="TalentOS", charset="UTF-8"', "cache-control": "no-store" } });
}
