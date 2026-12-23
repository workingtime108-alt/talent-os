import { randomUUID } from "node:crypto";
import { z } from "zod";
import { hashPassword } from "@/lib/auth";
import { sql } from "@/lib/db";
import { body, HttpError, route } from "@/lib/server";
import type { TeamUser } from "@/lib/types";

const createUserSchema = z.object({
  username: z
    .string()
    .trim()
    .toLowerCase()
    .min(2, "Username must be at least 2 characters")
    .max(40)
    .regex(/^[a-z0-9._-]+$/, "Username can use letters, numbers, dots, hyphens and underscores only"),
  display_name: z.string().trim().min(1, "Enter a display name").max(80),
  email: z.string().trim().max(120).optional().default(""),
  role: z.enum(["admin", "recruiter", "viewer"]).default("recruiter"),
  password: z.string().min(8, "Password must be at least 8 characters").max(200),
});

export const GET = route(
  async () => {
    const users = await sql<TeamUser>(
      `select id, username, display_name, email, role, is_active, created_at, last_login_at
       from app_users
       order by created_at asc, username asc`,
    );
    return { users };
  },
  { roles: ["admin"] },
);

export const POST = route(
  async (request) => {
    const input = await body(request, createUserSchema);
    const existing = await sql<{ id: string }>(
      "select id from app_users where lower(username) = $1 limit 1",
      [input.username],
    );
    if (existing.length > 0) {
      throw new HttpError(409, `Username "${input.username}" already exists`);
    }
    const id = randomUUID();
    const [created] = await sql<TeamUser>(
      `insert into app_users (id, username, display_name, email, role, password_hash, is_active)
       values ($1, $2, $3, $4, $5, $6, true)
       returning id, username, display_name, email, role, is_active, created_at, last_login_at`,
      [id, input.username, input.display_name, input.email, input.role, hashPassword(input.password)],
    );
    return Response.json({ user: created }, { status: 201, headers: { "cache-control": "private, no-store" } });
  },
  { roles: ["admin"] },
);
