import { sql } from "@/lib/db";
import { collegeTier } from "@/lib/engine/parse";
import { ENTITIES, type Entity } from "@/lib/schemas";
import { body, getOne, HttpError, route, update } from "@/lib/server";

type Ctx = { params: Promise<{ entity: string; id: string }> };
async function target({ params }: Ctx) {
  const { entity, id } = await params;
  if (!Object.hasOwn(ENTITIES, entity)) throw new HttpError(404, "Not found");
  return { table: entity as Entity, id };
}

export const PATCH = route<Ctx>(async (request, _viewer, ctx) => {
  const { table, id } = await target(ctx);
  const patch = await body<Record<string, unknown>>(request, ENTITIES[table].update);
  if (table === "candidates" && patch.college !== undefined && patch.college_tier === undefined) patch.college_tier = collegeTier(String(patch.college));
  if (table === "scorecards") throw new HttpError(405, "Saved evaluations cannot be edited");
  await update(table, id, patch);
  return getOne(table, id);
});

export const DELETE = route<Ctx>(async (_request, _viewer, ctx) => {
  const { table, id } = await target(ctx);
  await sql(`delete from ${table} where id = $1`, [id]);
  return { ok: true };
});
