import { z } from "zod";
import { hashPassword, verifyPassword } from "@/lib/auth";
import { sql } from "@/lib/db";
import { body, HttpError, route } from "@/lib/server";

const changeSchema = z.object({
  currentPassword: z.string().min(1, "Enter your current password").max(200),
  newPassword: z.string().min(8, "New password must be at least 8 characters").max(200),
});

export const POST = route(
  async (request, viewer) => {
    const input = await body(request, changeSchema);
    const rows = await sql<{ password_hash: string }>(
      "select password_hash from app_users where id = $1 limit 1",
      [viewer.id],
    );
    const row = rows[0];
    if (!row) throw new HttpError(404, "User account not found");
    if (!verifyPassword(input.currentPassword, row.password_hash)) {
      throw new HttpError(400, "Current password is incorrect");
    }
    await sql("update app_users set password_hash = $2 where id = $1", [
      viewer.id,
      hashPassword(input.newPassword),
    ]);
    return { ok: true };
  },
  { allowViewerWrite: true },
);
