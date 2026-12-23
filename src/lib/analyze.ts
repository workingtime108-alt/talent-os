import { z } from "zod";
import { matchResume, totalScore, verdict } from "./engine/match";
import type { Resume } from "./engine/parse";
import { ask } from "./llm";
import type { Analysis, Role } from "./types";

const pct = z.number().min(0).max(100);
const texts = z.array(z.string().max(500)).max(8);
const reply = z.object({
  scores: z.object({ must: pct, good: pct, experience: pct, education: pct }),
  matched: z.array(z.object({ skill: z.string(), note: z.string().max(300) })), missing: z.array(z.string()),
  strengths: texts, gaps: texts, flags: texts, summary: z.string().min(1).max(900),
});

export async function analyse(role: Role, resume: Resume): Promise<Analysis> {
  const base = matchResume(role, resume);
  const live = await ask(reply,
    `Assess this resume against the job. Return {"scores":{"must":0-100,"good":0-100,"experience":0-100,"education":0-100},"matched":[{"skill","note"}],"missing":["skill"],"strengths":[],"gaps":[],"flags":[],"summary":"2 sentences"}.
"matched" and "missing" must together cover every must-have skill, using the job's exact skill names. "note" says where the resume shows the skill. "flags" are things an interviewer should verify.`,
    { job: { title: role.title, track: role.track, min_exp: role.min_exp, max_exp: role.max_exp, education: role.education, must_have: role.must_have, good_to_have: role.good_to_have, responsibilities: role.responsibilities }, resume: resume.text.slice(0, 24_000) });
  if (!live) return base;
  const known = new Map(role.must_have.map((s) => [s.toLowerCase(), s]));
  const matched = live.matched.flatMap((m) => (known.has(m.skill.toLowerCase()) ? [{ ...m, skill: known.get(m.skill.toLowerCase())! }] : []));
  const missing = role.must_have.filter((s) => !matched.some((m) => m.skill === s));
  const breakdown = base.breakdown.map((b) => ({ ...b, score: Math.round(live.scores[b.key]), detail: b.key === "must" ? `${matched.length} of ${role.must_have.length} found` : b.detail }));
  const score = totalScore(breakdown);
  return { ...base, score, verdict: verdict(score), breakdown, matched, missing, partial: [], strengths: live.strengths, gaps: live.gaps, flags: live.flags, summary: live.summary, engine: "llm" };
}
