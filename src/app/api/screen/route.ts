import { analyse } from "@/lib/analyze";
import { sql } from "@/lib/db";
import { extractText, ExtractError } from "@/lib/engine/extract";
import { parseResume } from "@/lib/engine/parse";
import { screenInput } from "@/lib/schemas";
import { body, getCandidate, getRole, HttpError, insert, route, update } from "@/lib/server";

export const maxDuration = 60;
// The host rejects request bodies above about 4.5 MB.
const MAX_FILE = 4 * 1024 * 1024;

export const POST = route(async (request) => {
  let file: { name: string; mime: string; data: Uint8Array } | null = null;
  let text = "", roleId = "", candidateId: string | undefined;
  if (request.headers.get("content-type")?.startsWith("multipart/form-data")) {
    if (Number(request.headers.get("content-length") ?? 0) > MAX_FILE + 100_000) throw new HttpError(413, "Files can be up to 4 MB");
    const form = await request.formData();
    const upload = form.get("file");
    roleId = String(form.get("roleId") ?? "");
    if (!(upload instanceof File)) throw new HttpError(400, "Choose a resume file");
    if (upload.size > MAX_FILE) throw new HttpError(413, "Files can be up to 4 MB");
    const data = new Uint8Array(await upload.arrayBuffer());
    try {
      const out = await extractText(data, upload.name);
      text = out.text;
      file = { name: upload.name.slice(0, 200), mime: out.mime, data };
    } catch (error) {
      if (error instanceof ExtractError) throw new HttpError(422, error.message);
      throw error;
    }
  } else {
    const input = await body(request, screenInput);
    ({ roleId, candidateId } = input);
    text = input.text ?? "";
    if (!candidateId && text.length < 40) throw new HttpError(400, "Paste the full resume text");
  }
  const role = await getRole(roleId);

  if (candidateId) {
    const c = await getCandidate(candidateId);
    const [{ resume_text }] = await sql<{ resume_text: string }>("select resume_text from candidates where id = $1", [candidateId]);
    // A sourced lead may have no resume yet, so score what the recruiter has recorded.
    const profile = resume_text || [c.name, `${c.current_title}, ${c.current_company}`, c.experience ? `${c.experience} years of experience` : "", "SKILLS", c.skills.join(", "), "EDUCATION", c.college, "SUMMARY", c.notes].join("\n");
    const analysis = await analyse(role, parseResume(profile));
    await update("candidates", candidateId, { role_id: role.id, track: role.track, score: analysis.score, analysis });
    return getCandidate(candidateId);
  }

  const r = parseResume(text, file?.name);
  const analysis = await analyse(role, r);
  const campus = role.track === "campus";
  const fields = {
    name: r.name.slice(0, 200), email: r.email, phone: r.phone, role_id: role.id, track: role.track, college: r.college, college_tier: r.collegeTier,
    current_company: r.jobs[0]?.company.slice(0, 200) ?? "", current_title: r.jobs[0]?.title.slice(0, 200) ?? "", experience: Math.min(60, r.experience),
    ctc: r.ctc, expected_ctc: r.expectedCtc, notice_period: r.notice, location: r.location, skills: r.skills, profile_url: r.links[0] ?? "",
    resume_text: text, score: analysis.score, analysis,
  };
  const [same] = r.email ? await sql<{ id: string }>("select id from candidates where lower(email) = lower($1) and role_id = $2 limit 1", [r.email, role.id]) : [];
  let id = same?.id;
  if (id) await update("candidates", id, fields);
  else [id] = await insert("candidates", [{ ...fields, source: campus ? "Campus Drive" : "Resume Upload", origin: "screener" }]);
  if (file) {
    await sql("insert into resume_files (candidate_id, filename, mime, data) values ($1,$2,$3,$4) on conflict (candidate_id) do update set filename = $2, mime = $3, data = $4",
      [id, file.name, file.mime, Buffer.from(file.data)]);
  } else await sql("delete from resume_files where candidate_id = $1", [id]);
  return { ...(await getCandidate(id)), updated: !!same };
});
