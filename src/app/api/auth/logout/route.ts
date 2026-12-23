import {
  clearSessionCookieHeader,
  deleteSessionByToken,
  parseCookie,
  SESSION_COOKIE,
} from "@/lib/auth";

export async function POST(request: Request) {
  const token = parseCookie(request.headers.get("cookie"), SESSION_COOKIE);
  if (token) {
    await deleteSessionByToken(token).catch(() => undefined);
  }
  return Response.json(
    { ok: true },
    {
      status: 200,
      headers: {
        "cache-control": "no-store",
        "set-cookie": clearSessionCookieHeader(),
      },
    },
  );
}
