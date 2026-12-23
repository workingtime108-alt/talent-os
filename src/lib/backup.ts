import { sql, transaction, type Query } from "./db";
import { BACKUP_ROWS, type BackupTable } from "./schemas";
import { HttpError, value } from "./server";

/** Parents come before children, so references resolve in this order. */
const TABLES = ["roles", "candidates", "resume_files", "outreach", "scorecards", "interviews"] as const;

export function exportBackup(): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  const chunks = (async function* () {
    // The AI key is left out on purpose: a backup file is easy to share by mistake.
    const settings = await sql("select key, value from settings where key in ('company','recruiter')");
    yield `{"app":"talentos","version":1,"exported_at":${JSON.stringify(new Date().toISOString())},"tables":{"settings":${JSON.stringify(settings)}`;
    for (const table of TABLES) {
      yield `,"${table}":[`;
      const files = table === "resume_files", key = files ? "candidate_id" : "id";
      let last = "", first = true;
      for (;;) {
        const rows: Record<string, unknown>[] = files
          ? await sql("select candidate_id, filename, mime, replace(encode(data, 'base64'), E'\\n', '') as data from resume_files where candidate_id > $1 order by candidate_id limit 1", [last])
          : await sql(`select * from ${table} where id > $1 order by id limit 200`, [last]);
        if (!rows.length) break;
        yield (first ? "" : ",") + rows.map((r) => JSON.stringify(r)).join(",");
        first = false;
        last = String(rows.at(-1)![key]);
      }
      yield "]";
    }
    // Restore refuses a file without this, so a download that was cut short cannot pass as complete.
    yield `},"complete":true}`;
  })();
  return new ReadableStream({
    async pull(controller) {
      const { value: text, done } = await chunks.next();
      if (done) controller.close(); else controller.enqueue(encoder.encode(text));
    },
  });
}

export async function savePart(p: { importId: string; unit: number; slice: number; kind: BackupTable; payload: string }) {
  await sql("delete from import_parts where created_at < now() - interval '1 day'");
  const [{ n }] = await sql<{ n: number }>("select count(*)::int as n from import_parts");
  if (n > 1500) throw new HttpError(413, "This backup is too large to restore here");
  await sql("insert into import_parts (import_id, unit, slice, kind, payload) values ($1,$2,$3,$4,$5) on conflict (import_id, unit, slice) do update set kind = $4, payload = $5", [p.importId, p.unit, p.slice, p.kind, p.payload]);
}

async function upsert(q: Query, table: string, key: string, rows: Record<string, unknown>[]) {
  for (let i = 0; i < rows.length; i += 200) {
    const batch = rows.slice(i, i + 200), cols = Object.keys(batch[0]), params: unknown[] = [];
    const tuples = batch.map((r) => `(${cols.map((c) => `$${params.push(value(c, r[c]))}`).join(",")})`);
    await q(`insert into ${table} (${cols.join(",")}) values ${tuples.join(",")} on conflict (${key}) do update set ${cols.filter((c) => c !== key).map((c) => `${c} = excluded.${c}`).join(",")}`, params);
  }
}

export async function applyRestore(importId: string, parts: number, mode: "merge" | "replace"): Promise<Record<string, number>> {
  return transaction(async (q) => {
    const units = await q<{ unit: number; kind: BackupTable; n: number }>("select unit, min(kind) as kind, count(*)::int as n from import_parts where import_id = $1 group by unit order by unit", [importId]);
    if (units.reduce((n, u) => n + u.n, 0) !== parts) throw new HttpError(409, "Part of the backup did not arrive. Try again.");
    if (mode === "replace") for (const t of ["interviews", "scorecards", "outreach", "resume_files", "candidates", "roles"]) await q(`delete from ${t}`);
    const counts: Record<string, number> = {};
    for (const table of ["settings", ...TABLES] as const) {
      const known = async (t: string) => new Set((await q<{ id: string }>(`select id from ${t}`)).map((r) => r.id));
      const roles = table === "settings" || table === "roles" ? null : await known("roles");
      const people = roles && table !== "candidates" ? await known("candidates") : null;
      for (const { unit } of units.filter((u) => u.kind === table)) {
        const [{ text }] = await q<{ text: string }>("select string_agg(payload, '' order by slice) as text from import_parts where import_id = $1 and unit = $2", [importId, unit]);
        let raw: unknown;
        try { raw = JSON.parse(text); } catch { throw new HttpError(400, "The backup file is damaged"); }
        const parsed = BACKUP_ROWS[table].array().safeParse(raw);
        if (!parsed.success) { const at = parsed.error.issues[0]; throw new HttpError(400, `The backup has ${table.replace("_", " ")} data this app cannot read (${at.path.slice(1).join(".") || "row"}). Nothing was changed.`); }
        let rows = parsed.data as Record<string, unknown>[];
        // Two rows with one id cannot be written by a single statement. The last one wins.
        const key = table === "settings" ? "key" : table === "resume_files" ? "candidate_id" : "id";
        rows = [...new Map(rows.map((r) => [r[key], r])).values()];
        if (roles) rows = rows.map((r) => ("role_id" in r && !roles.has(r.role_id as string) ? { ...r, role_id: null } : r));
        if (table === "resume_files") rows = rows.filter((r) => people!.has(r.candidate_id as string)).map((r) => ({ ...r, data: Buffer.from(r.data as string, "base64") }));
        else if (people) rows = rows.map((r) => (people.has(r.candidate_id as string) ? r : { ...r, candidate_id: null }));
        if (table === "settings" && mode === "merge") { const mine = new Set((await q<{ key: string }>("select key from settings where value <> ''")).map((r) => r.key)); rows = rows.filter((r) => !mine.has(r.key as string)); }
        if (rows.length) await upsert(q, table, key, rows);
        counts[table] = (counts[table] ?? 0) + rows.length;
      }
    }
    await q("delete from import_parts where import_id = $1", [importId]);
    return counts;
  });
}
