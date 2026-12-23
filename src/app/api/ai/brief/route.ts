import { z } from "zod";
import { buildBrief } from "@/lib/engine/interview";
import { ask } from "@/lib/llm";
import { briefInput } from "@/lib/schemas";
import { body, getCandidate, getRole, route } from "@/lib/server";

export const maxDuration = 60;
const lines = z.array(z.string().max(500)).min(1).max(6);
const reply = z.object({ headline: z.string().min(10).max(700), focus: lines, questions: lines });

export const POST = route(async (request) => {
  const i = await body(request, briefInput);
  const [role, c] = await Promise.all([getRole(i.roleId), getCandidate(i.candidateId)]);
  const base = buildBrief(role, c, i.round);
  const live = await ask(reply, `Write an interviewer brief for the ${i.round} round. Return {"headline":"two-sentence summary","focus":["areas to probe and why"],"questions":["up to 5 questions"]}.`,
    { role: { title: role.title, must_have: role.must_have, responsibilities: role.responsibilities }, candidate: { facts: base.facts, analysis: c.analysis } });
  return live ? { ...base, ...live, engine: "llm" } : base;
});
