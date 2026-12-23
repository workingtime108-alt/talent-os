import { z } from "zod";
import { buildJd } from "@/lib/engine/jd";
import { ask } from "@/lib/llm";
import { jdInput } from "@/lib/schemas";
import { body, route } from "@/lib/server";

export const maxDuration = 60;
const items = (n: number) => z.array(z.string().max(500)).max(n);
const reply = z.object({
  overview: z.string().min(20).max(2500), responsibilities: items(10).min(3), must_have: items(12).min(2), good_to_have: items(10), education: z.string().max(300),
  min_exp: z.number().min(0).max(40), max_exp: z.number().min(0).max(45), assumptions: items(8),
});

export const POST = route(async (request) => {
  const i = await body(request, jdInput);
  const base = buildJd(i);
  const live = await ask(reply,
    `Turn these hiring manager notes into a job description. Return {"overview","responsibilities":[],"must_have":["short skill names"],"good_to_have":["short skill names"],"education","min_exp":number,"max_exp":number,"assumptions":["anything you added that the notes did not say"]}. Use inclusive language and avoid buzzwords.`,
    { intake: i });
  return live ? { ...base, ...live, engine: "llm" } : { ...base, engine: "builtin" };
});
