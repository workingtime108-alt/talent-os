import { z } from "zod";
import {
  createSession,
  ensureAdminSeeded,
  sessionCookieHeader,
  verifyPassword,
} from "@/lib/auth";
import { sql } from "@/lib/db";
import type { UserRole } from "@/lib/types";

const loginSchema = z.object({
  username: z.string().trim().min(1, "Enter your username").max(64),
  password: z.string().min(1, "Enter your password").max(200),
});

export async function POST(request: Request) {
  const headers = { "cache-control": "no-store" };
  try {
    await ensureAdminSeeded();
    const raw = await request.json().catch(() => null);
    const parsed = loginSchema.safeParse(raw);
    if (!parsed.success) {
      return Response.json(
        { error: parsed.error.issues[0]?.message ?? "Enter username and password" },
        { status: 400, headers },
      );
    }

    const username = parsed.data.username.toLowerCase();
    const rows = await sql<{
      id: string;
      username: string;
      display_name: string;
      email: string;
      role: UserRole;
      password_hash: string;
      is_active: boolean;
    }>(
      "select id, username, display_name, email, role, password_hash, is_active from app_users where lower(username) = $1 limit 1",
      [username],
    );

    const user = rows[0];
    if (!user || !verifyPassword(parsed.data.password, user.password_hash)) {
      return Response.json({ error: "Invalid username or password" }, { status: 401, headers });
    }
    if (!user.is_active) {
      return Response.json({ error: "Your account is deactivated. Contact your admin." }, { status: 403, headers });
    }

    const { token } = await createSession(user.id);
    return Response.json(
      {
        user: {
          id: user.id,
          username: user.username,
          name: user.display_name,
          email: user.email,
          role: user.role,
        },
      },
      {
        status: 200,
        headers: {
          ...headers,
          "set-cookie": sessionCookieHeader(token),
        },
      },
    );
  } catch (error) {
    console.error("Login failed:", error instanceof Error ? error.message : "unknown error");
    return Response.json({ error: "Sign in failed. Try again." }, { status: 500, headers });
  }
}
