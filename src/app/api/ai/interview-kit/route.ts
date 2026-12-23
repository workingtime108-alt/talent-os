import { z } from "zod";
import { buildKit } from "@/lib/engine/interview";
import { ask } from "@/lib/llm";
import { kitInput } from "@/lib/schemas";
import { body, getCandidate, getRole, route } from "@/lib/server";

export const maxDuration = 60;
const reply = z.object({ questions: z.array(z.object({ competency: z.string(), question: z.string().min(10).max(1000), good: z.string().min(5).max(1000), why: z.string().max(200).optional() })).min(5).max(16) });

export const POST = route(async (request) => {
  const i = await body(request, kitInput);
  const [role, c] = await Promise.all([getRole(i.roleId), i.candidateId ? getCandidate(i.candidateId) : null]);
  const kit = buildKit(role, i.round, c);
  const names = kit.competencies.map((k) => k.name);
  const live = await ask(reply,
    `Write 10 interview questions for the ${i.round} round. Return {"questions":[{"competency","question","good","why"}]}. "competency" must be one of ${JSON.stringify(names)}. "good" says what a strong answer includes. Set "why" to "Specific to ${c ? "this candidate" : "the role"}" only for questions based on the candidate's resume, otherwise leave it out. Do not ask about age, marriage, family, religion, caste or health.`,
    { role: { title: role.title, level: role.level, must_have: role.must_have, responsibilities: role.responsibilities }, candidate: c ? { title: c.current_title, highlights: c.analysis?.highlights, missing: c.analysis?.missing, flags: c.analysis?.flags } : "none" });
  const questions = live?.questions.filter((q) => names.includes(q.competency)) ?? [];
  return questions.length >= 5 ? { ...kit, questions, engine: "llm" } : kit;
});
