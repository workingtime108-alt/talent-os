import { sql } from "@/lib/db";
import { HttpError, route } from "@/lib/server";

type Ctx = { params: Promise<{ id: string }> };

export const GET = route<Ctx>(async (_request, _viewer, { params }) => {
  const { id } = await params;
  const [row] = await sql<{ name: string; resume_text: string; filename: string | null; mime: string | null; data: Uint8Array | null }>(
    "select c.name, c.resume_text, f.filename, f.mime, f.data from candidates c left join resume_files f on f.candidate_id = c.id where c.id = $1", [id]);
  if (!row || (!row.data && !row.resume_text)) throw new HttpError(404, "No resume is saved for this candidate");
  const name = (row.filename ?? `${row.name} resume.txt`).replace(/[^\w. -]+/g, "_");
  const show = !row.data || row.mime !== "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  return new Response(row.data ? new Uint8Array(row.data) : row.resume_text, {
    headers: {
      "content-type": row.data && row.mime !== "text/plain" ? row.mime! : "text/plain; charset=utf-8",
      "content-disposition": `${show ? "inline" : "attachment"}; filename="${name}"`,
      "x-content-type-options": "nosniff", "cache-control": "private, no-store",
    },
  });
});
