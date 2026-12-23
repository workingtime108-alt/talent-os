import { z } from "zod";
import { hashPassword } from "@/lib/auth";
import { sql } from "@/lib/db";
import { body, HttpError, route } from "@/lib/server";
import type { TeamUser } from "@/lib/types";

const patchUserSchema = z.object({
  display_name: z.string().trim().min(1).max(80).optional(),
  email: z.string().trim().max(120).optional(),
  role: z.enum(["admin", "recruiter", "viewer"]).optional(),
  is_active: z.boolean().optional(),
  password: z.string().min(8, "Password must be at least 8 characters").max(200).optional(),
});

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = route<Ctx>(
  async (request, viewer, ctx) => {
    const { id } = await ctx.params;
    const input = await body(request, patchUserSchema);

    if (id === viewer.id) {
      if (input.is_active === false) throw new HttpError(400, "You cannot deactivate your own admin account");
      if (input.role && input.role !== "admin") throw new HttpError(400, "You cannot remove your own admin role");
    }

    const sets: string[] = [];
    const params: unknown[] = [id];
    if (input.display_name !== undefined) sets.push(`display_name = $${params.push(input.display_name)}`);
    if (input.email !== undefined) sets.push(`email = $${params.push(input.email)}`);
    if (input.role !== undefined) sets.push(`role = $${params.push(input.role)}`);
    if (input.is_active !== undefined) sets.push(`is_active = $${params.push(input.is_active)}`);
    if (input.password !== undefined) sets.push(`password_hash = $${params.push(hashPassword(input.password))}`);

    if (!sets.length) throw new HttpError(400, "No changes provided");

    const [updated] = await sql<TeamUser>(
      `update app_users set ${sets.join(", ")} where id = $1
       returning id, username, display_name, email, role, is_active, created_at, last_login_at`,
      params,
    );
    if (!updated) throw new HttpError(404, "User not found");

    if (input.is_active === false) {
      await sql("delete from app_sessions where user_id = $1", [id]);
    }
    return { user: updated };
  },
  { roles: ["admin"] },
);

export const DELETE = route<Ctx>(
  async (_request, viewer, ctx) => {
    const { id } = await ctx.params;
    if (id === viewer.id) throw new HttpError(400, "You cannot delete your own account");
    const rows = await sql<{ id: string }>("delete from app_users where id = $1 returning id", [id]);
    if (!rows.length) throw new HttpError(404, "User not found");
    return { ok: true };
  },
  { roles: ["admin"] },
);
