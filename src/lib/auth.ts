import { createHash, randomBytes, randomUUID, scryptSync, timingSafeEqual } from "node:crypto";
import { sql } from "./db";
import type { UserRole } from "./types";

export const SESSION_COOKIE = "talentos_session";
export const SESSION_MAX_AGE = 14 * 24 * 60 * 60; // 14 days

export type AuthUser = {
  id: string;
  username: string;
  display_name: string;
  email: string;
  role: UserRole;
  is_active: boolean;
  created_at?: string;
  last_login_at?: string | null;
};

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, hashHex] = parts;
  if (!salt || !hashHex) return false;
  const expected = Buffer.from(hashHex, "hex");
  const actual = scryptSync(password, salt, expected.length);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function parseCookie(header: string | null, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq === -1) continue;
    const key = part.slice(0, eq).trim();
    if (key === name) {
      return decodeURIComponent(part.slice(eq + 1).trim());
    }
  }
  return null;
}

export function sessionCookieHeader(token: string, maxAge = SESSION_MAX_AGE): string {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

export function clearSessionCookieHeader(): string {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`;
}

const seedCache = globalThis as unknown as { adminSeedPromise?: Promise<void> };

export function ensureAdminSeeded(): Promise<void> {
  if (!seedCache.adminSeedPromise) {
    seedCache.adminSeedPromise = (async () => {
      const rows = await sql<{ n: number }>("select count(*)::int as n from app_users");
      if ((rows[0]?.n ?? 0) > 0) return;

      const username = (process.env.ADMIN_USERNAME?.trim() || process.env.APP_USER?.trim() || "chaudhary").toLowerCase();
      const password = process.env.ADMIN_PASSWORD?.trim() || process.env.APP_PASSWORD?.trim() || "";
      if (password.length < 8) {
        console.warn("auth: No users exist and ADMIN_PASSWORD/APP_PASSWORD is not set (min 8 chars).");
        return;
      }
      const displayName = process.env.ADMIN_DISPLAY_NAME?.trim() || (username === "chaudhary" ? "Chaudhary" : username);
      await sql(
        `insert into app_users (id, username, display_name, email, role, password_hash, is_active)
         values ($1, $2, $3, '', 'admin', $4, true)
         on conflict (username) do nothing`,
        [randomUUID(), username, displayName, hashPassword(password)],
      );
    })().catch((err) => {
      seedCache.adminSeedPromise = undefined;
      throw err;
    });
  }
  return seedCache.adminSeedPromise;
}

export async function createSession(userId: string): Promise<{ token: string; expiresAt: Date }> {
  const token = randomBytes(32).toString("base64url");
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + SESSION_MAX_AGE * 1000);
  await sql(
    "insert into app_sessions (token_hash, user_id, expires_at) values ($1, $2, $3)",
    [tokenHash, userId, expiresAt.toISOString()],
  );
  await sql("update app_users set last_login_at = now() where id = $1", [userId]);
  // Opportunistic cleanup of expired sessions
  void sql("delete from app_sessions where expires_at <= now()").catch(() => undefined);
  return { token, expiresAt };
}

export async function deleteSessionByToken(token: string): Promise<void> {
  if (!token) return;
  await sql("delete from app_sessions where token_hash = $1", [hashToken(token)]);
}

export async function getSessionUser(request: Request): Promise<AuthUser | null> {
  await ensureAdminSeeded();
  const token = parseCookie(request.headers.get("cookie"), SESSION_COOKIE);
  if (!token) return null;
  const rows = await sql<AuthUser>(
    `select u.id, u.username, u.display_name, u.email, u.role, u.is_active, u.created_at, u.last_login_at
     from app_sessions s
     join app_users u on u.id = s.user_id
     where s.token_hash = $1 and s.expires_at > now() and u.is_active = true
     limit 1`,
    [hashToken(token)],
  );
  return rows[0] ?? null;
}
