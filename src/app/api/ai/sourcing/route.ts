import { z } from "zod";
import { buildSearches } from "@/lib/engine/sourcing";
import { ask } from "@/lib/llm";
import { sourcingInput } from "@/lib/schemas";
import { body, route } from "@/lib/server";

export const maxDuration = 60;
const reply = z.object({ titles: z.array(z.string().max(80)).min(1).max(5), skills: z.array(z.string().max(60)).min(1).max(7) });

export const POST = route(async (request) => {
  const input = await body(request, sourcingInput);
  const base = buildSearches(input);
  // The model only picks search terms. The query syntax stays in code so it is always valid.
  const live = await ask(reply, `Pick search terms for sourcing this role in India. Return {"titles":["up to 5 job titles people really use, best first"],"skills":["up to 7 skills to search, most selective first"]}.`, { role: input });
  if (!live) return base;
  const tuned = buildSearches({ ...input, skills: live.skills }, live.titles);
  return { ...tuned, engine: "llm" };
});
