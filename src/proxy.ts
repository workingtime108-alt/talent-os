import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE } from "./lib/auth";
import { selfHosted } from "./lib/selfhost";

const PUBLIC_PATHS = new Set(["/login", "/api/health", "/api/auth/login", "/api/auth/logout"]);

export function proxy(request: NextRequest) {
  if (!selfHosted()) return NextResponse.next();
  const { pathname } = request.nextUrl;
  if (PUBLIC_PATHS.has(pathname)) return NextResponse.next();

  const hasSession = Boolean(request.cookies.get(SESSION_COOKIE)?.value);
  if (hasSession) return NextResponse.next();

  if (pathname.startsWith("/api/")) {
    return NextResponse.json(
      { error: "Sign in required" },
      { status: 401, headers: { "cache-control": "no-store" } },
    );
  }
  const loginUrl = new URL("/login", request.url);
  if (pathname !== "/") loginUrl.searchParams.set("next", pathname);
  return NextResponse.redirect(loginUrl);
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg).*)"] };
