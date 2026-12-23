import { AiInputError, readAiSettings, removeAi, resolveInput, saveAi, setAiMode } from "@/lib/ai-config";
import { testConnection } from "@/lib/llm";
import { BlockedHostError, checkUrl } from "@/lib/outbound";
import { aiInput } from "@/lib/schemas";
import { body, HttpError, route } from "@/lib/server";

export const maxDuration = 60;

export const GET = route(readAiSettings, { roles: ["admin"] });

export const POST = route(async (request) => {
  const i = await body(request, aiInput);
  try {
    if (i.action === "test") return await testConnection(await resolveInput(i));
    if (i.action === "save") {
      checkUrl(new URL((await resolveInput(i)).base));
      await saveAi(i);
    } else if (i.action === "mode") await setAiMode(i.mode);
    else await removeAi();
  } catch (error) {
    if (error instanceof AiInputError || error instanceof BlockedHostError) throw new HttpError(400, error.message);
    throw error;
  }
  return readAiSettings();
}, { roles: ["admin"] });
