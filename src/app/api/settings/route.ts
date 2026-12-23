import { sql } from "@/lib/db";
import { settingsInput } from "@/lib/schemas";
import { body, getSettings, route } from "@/lib/server";

export const PUT = route(async (request, viewer) => {
  const input = await body(request, settingsInput);
  for (const [key, value] of Object.entries(input)) {
    await sql("insert into settings (key, value) values ($1, $2) on conflict (key) do update set value = $2", [key, value]);
  }
  return getSettings(viewer);
}, { roles: ["admin"] });
