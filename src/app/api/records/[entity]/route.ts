import { evaluate } from "@/lib/engine/interview";
import { collegeTier } from "@/lib/engine/parse";
import { ENTITIES, type Entity } from "@/lib/schemas";
import { body, getOne, HttpError, insert, route } from "@/lib/server";

type Ctx = { params: Promise<{ entity: string }> };

export const POST = route<Ctx>(async (request, _viewer, { params }) => {
  const { entity } = await params;
  if (!Object.hasOwn(ENTITIES, entity)) throw new HttpError(404, "Not found");
  const table = entity as Entity;
  const row: Record<string, unknown> = await body<Record<string, unknown>>(request, ENTITIES[table].create);
  if (table === "candidates" && row.college && !row.college_tier) row.college_tier = collegeTier(String(row.college));
  if (table === "scorecards") {
    const { overall, recommendation, complete } = evaluate((row.kit as never as { competencies: [] }).competencies, row.ratings as never);
    if (!complete) throw new HttpError(400, "Score every competency before saving");
    Object.assign(row, { overall, recommendation });
  }
  for (const k of Object.keys(row)) if (row[k] === undefined) delete row[k];
  const [id] = await insert(table, [row]);
  return getOne(table, id);
});
