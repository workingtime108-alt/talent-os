import { transaction } from "@/lib/db";
import { dataInput } from "@/lib/schemas";
import { clearSample, insertSample } from "@/lib/seed";
import { body, route } from "@/lib/server";

export const POST = route(async (request) => {
  const { action } = await body(request, dataInput);
  await transaction(async (q) => {
    if (action === "clear-all") for (const t of ["interviews", "scorecards", "outreach", "candidates", "roles"]) await q(`delete from ${t}`);
    else await clearSample(q);
    // Sample roles the user kept are left as they are.
    if (action === "restore-sample") await insertSample(q);
  });
  return { ok: true };
}, { roles: ["admin"] });
