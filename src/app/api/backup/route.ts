import { applyRestore, exportBackup, savePart } from "@/lib/backup";
import { restoreInput } from "@/lib/schemas";
import { body, route } from "@/lib/server";

export const maxDuration = 300;

export const GET = route(async () => new Response(exportBackup(), {
  headers: { "content-type": "application/json; charset=utf-8", "cache-control": "private, no-store", "content-disposition": `attachment; filename="talentos-backup-${new Date().toISOString().slice(0, 10)}.json"` },
}), { roles: ["admin"] });

export const POST = route(async (request) => {
  const i = await body(request, restoreInput, 4_400_000);
  if (i.action === "part") return savePart(i);
  return applyRestore(i.importId, i.parts, i.mode);
}, { roles: ["admin"] });
