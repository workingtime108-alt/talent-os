import { z } from "zod";
import { requireIdentity } from "../../cursor/identity";
import { getSessionUser } from "./auth";
import { sql, type Query } from "./db";
import { seedOnce } from "./seed";
import { selfHosted } from "./selfhost";
import type { Candidate, Role, UserRole } from "./types";

export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export type Viewer = {
  id: string;
  username: string;
  name: string;
  email: string;
  role: UserRole;
};

async function viewerOf(request: Request): Promise<Viewer | Response> {
  if (selfHosted()) {
    const user = await getSessionUser(request);
    if (!user) {
      return Response.json(
        { error: "Sign in required" },
        { status: 401, headers: { "cache-control": "no-store" } },
      );
    }
    return {
      id: user.id,
      username: user.username,
      name: user.display_name,
      email: user.email,
      role: user.role,
    };
  }
  const identity = await requireIdentity(request);
  return identity instanceof Response
    ? identity
    : { id: "local", username: "local", name: identity.name, email: identity.email, role: "admin" };
}

function crossSite(request: Request): boolean {
  if (request.method === "GET" || request.method === "HEAD") return false;
  const site = request.headers.get("sec-fetch-site");
  if (site) return site !== "same-origin" && site !== "none";
  const origin = request.headers.get("origin");
  if (!origin || origin === "null") return true;
  // Browsers leave out Sec-Fetch-Site on plain http. Grok Build rewrites Host, so compare only when self-hosted.
  if (!selfHosted()) return false;
  const host = URL.canParse(origin) ? new URL(origin).host : "";
  return host !== request.headers.get("host") && host !== request.headers.get("x-forwarded-host");
}

export type RouteOptions = {
  roles?: UserRole[];
  allowViewerWrite?: boolean;
};

/** Wraps a route: signed-in viewers only, role-checked, same-site writes only, JSON errors. */
export function route<C = unknown>(
  fn: (request: Request, viewer: Viewer, ctx: C) => Promise<unknown>,
  options?: RouteOptions,
) {
  return async (request: Request, ctx: C): Promise<Response> => {
    const headers = { "cache-control": "private, no-store" };
    try {
      const viewer = await viewerOf(request);
      if (viewer instanceof Response) return viewer;
      if (crossSite(request)) throw new HttpError(403, "Cross-site request refused");
      if (options?.roles && !options.roles.includes(viewer.role)) {
        throw new HttpError(403, "You do not have permission for this action");
      }
      if (
        viewer.role === "viewer" &&
        request.method !== "GET" &&
        request.method !== "HEAD" &&
        !options?.allowViewerWrite
      ) {
        throw new HttpError(403, "Viewers have read-only access");
      }
      await seedOnce();
      const result = await fn(request, viewer, ctx);
      return result instanceof Response ? result : Response.json(result ?? { ok: true }, { headers });
    } catch (error) {
      if (error instanceof HttpError) return Response.json({ error: error.message }, { status: error.status, headers });
      if (error instanceof z.ZodError) return Response.json({ error: error.issues[0]?.message ?? "Check the form and try again" }, { status: 400, headers });
      console.error("Request failed:", error instanceof Error ? error.message : "unknown error");
      return Response.json({ error: "Something went wrong. Try again." }, { status: 500, headers });
    }
  };
}

export async function body<T>(request: Request, schema: z.ZodType<T>, max = 400_000): Promise<T> {
  const text = await request.text();
  if (text.length > max) throw new HttpError(413, "That is too much text for one request");
  let json: unknown;
  try { json = JSON.parse(text); } catch { throw new HttpError(400, "Expected JSON"); }
  return schema.parse(json);
}

const JSON_COLUMNS = new Set(["skills", "analysis", "responsibilities", "must_have", "good_to_have", "kit", "ratings"]);
export const value = (k: string, v: unknown) => (JSON_COLUMNS.has(k) && v !== null ? JSON.stringify(v) : v);
export type Table = "roles" | "candidates" | "outreach" | "scorecards" | "interviews";

// Table and column names come from code and zod schemas, never from the request.
export async function insert(table: Table, rows: Record<string, unknown>[], q: Query = sql): Promise<string[]> {
  if (!rows.length) return [];
  const cols = Object.keys(rows[0]);
  const params: unknown[] = [];
  const tuples = rows.map((r) => `(${cols.map((c) => `$${params.push(value(c, r[c]))}`).join(",")})`);
  const out = await q<{ id: string }>(`insert into ${table} (${cols.join(",")}) values ${tuples.join(",")} on conflict do nothing returning id`, params);
  return out.map((r) => r.id);
}

export async function update(table: Table, id: string, patch: Record<string, unknown>): Promise<void> {
  const cols = Object.keys(patch).filter((c) => patch[c] !== undefined);
  const params: unknown[] = [id];
  const set = cols.map((c) => `${c} = $${params.push(value(c, patch[c]))}`);
  if (table === "candidates") set.push("updated_at = now()");
  if (!set.length) return;
  const rows = await sql(`update ${table} set ${set.join(", ")} where id = $1 returning id`, params);
  if (!rows.length) throw new HttpError(404, "That record no longer exists");
}

const CANDIDATE_COLS = `c.id, c.name, c.email, c.phone, c.role_id, c.track, c.college, c.college_tier, c.source, c.origin, c.in_pipeline, c.stage, c.decision,
  c.current_company, c.current_title, c.experience, c.ctc, c.expected_ctc, c.notice_period, c.location, c.skills, c.profile_url, c.resume_url, c.notes, c.score,
  c.analysis, c.is_sample, c.created_at, c.updated_at, (c.resume_text <> '') as has_text, exists(select 1 from resume_files f where f.candidate_id = c.id) as has_file`;

const SELECTS: Record<Table, string> = {
  roles: "select * from roles t", outreach: "select * from outreach t", scorecards: "select * from scorecards t", interviews: "select * from interviews t",
  candidates: `select ${CANDIDATE_COLS} from candidates c`,
};
const ORDER: Record<Table, string> = {
  roles: "t.created_at desc, t.id", outreach: "t.created_at desc, t.id", scorecards: "t.created_at desc, t.id", interviews: "t.starts_at, t.id", candidates: "c.created_at desc, c.id",
};
export const listAll = <T,>(table: Table) => sql<T>(`${SELECTS[table]} order by ${ORDER[table]} limit 5000`);
export async function getOne<T>(table: Table, id: string): Promise<T> {
  const [row] = await sql<T>(`${SELECTS[table]} where ${table === "candidates" ? "c" : "t"}.id = $1`, [id]);
  if (!row) throw new HttpError(404, "That record no longer exists");
  return row;
}
export const getRole = (id: string) => getOne<Role>("roles", id);
export const getCandidate = (id: string) => getOne<Candidate>("candidates", id);

export async function getSettings(viewer: Viewer) {
  const rows = await sql<{ key: string; value: string }>("select key, value from settings where key in ('company','recruiter')");
  const map = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  return { company: map.company ?? "", recruiter: map.recruiter || viewer.name };
}
