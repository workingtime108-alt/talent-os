import { NextResponse, type NextRequest } from "next/server";
import { checkPassword, selfHosted } from "./lib/selfhost";

export function proxy(request: NextRequest) {
  return (selfHosted() && checkPassword(request.headers)) || NextResponse.next();
}

export const config = { matcher: ["/((?!_next/static|api/health|icon.svg).*)"] };
