import { sql } from "@/lib/db";

export const dynamic = "force-dynamic";

/** For uptime checks on self-hosted servers. Says only whether the database answers. */
export async function GET() {
  try {
    await sql("select 1");
    return Response.json({ ok: true });
  } catch {
    return Response.json({ ok: false }, { status: 503 });
  }
}
