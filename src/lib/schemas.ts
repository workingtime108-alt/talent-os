import { z } from "zod";
import { PROVIDER_IDS } from "./providers";
import { CHANNELS, DECISIONS, INTERVIEW_STATUSES, OUTREACH_STAGES, ROLE_STATUSES, ROUNDS, STAGES, TONES, TRACKS } from "./types";

// No .default() here: a partial update must leave absent columns alone.
const s = (max = 200) => z.string().trim().max(max);
const id = z.string().max(64).nullable();
const strings = (n: number, max = 400) => z.array(s(max)).max(n).transform((a) => a.filter(Boolean));
const url = s(1000).transform((v) => (v && !/^[a-z][a-z\d+.-]*:/i.test(v) ? `https://${v}` : v))
  .refine((v) => v === "" || (/^https?:\/\//i.test(v) && URL.canParse(v)), "Enter a valid web link");
// Teams often say "waitlist"; those candidates count as Shortlisted here.
const stage = z.string().transform((v) => (/^\s*wait[\s-]?list/i.test(v) ? "Shortlisted" : v)).pipe(z.enum(STAGES));

const role = z.object({
  title: s().min(1, "Add a role title"), level: s(), team: s(), location: s(), track: z.enum(TRACKS), ctc: s(),
  min_exp: z.number().min(0).max(50), max_exp: z.number().min(0).max(50), education: s(500), overview: s(4000),
  responsibilities: strings(30, 600), must_have: strings(30), good_to_have: strings(30), status: z.enum(ROLE_STATUSES),
});
const candidate = z.object({
  name: s().min(1, "Add a name"), email: s().refine((v) => v === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), "Enter a valid email"), phone: s(40),
  role_id: id, track: z.enum(TRACKS), college: s(), college_tier: s(20), source: s(60), origin: z.enum(["manual", "sourced", "screener"]),
  in_pipeline: z.boolean(), stage, decision: z.enum(DECISIONS), current_company: s(), current_title: s(),
  experience: z.number().min(0).max(60), ctc: s(60), expected_ctc: s(60), notice_period: s(60), location: s(),
  skills: strings(80), profile_url: url, resume_url: url, notes: s(5000),
});
const outreach = z.object({
  candidate_id: id, role_id: id, candidate_name: s(), role_title: s(), channel: z.enum(CHANNELS), stage: z.enum(OUTREACH_STAGES),
  tone: z.enum(TONES), subject: s(300), body: s(8000).min(1, "The message is empty"),
});
const scorecard = z.object({
  candidate_id: id, role_id: id, candidate_name: s().min(1, "Add a candidate name"), role_title: s(), round: z.enum(ROUNDS), interviewer: s(),
  kit: z.object({
    questions: z.array(z.object({ competency: s(), question: s(1500), good: s(1500), why: s().optional() })).max(40),
    competencies: z.array(z.object({ name: s(), weight: z.number().min(0).max(100), anchors: z.object({ 1: s(500), 3: s(500), 5: s(500) }) })).min(1).max(12),
    engine: z.enum(["builtin", "llm"]),
  }),
  ratings: z.record(s(), z.object({ score: z.number().int().min(0).max(5), note: s(2000) })), notes: s(5000),
});
const interview = z.object({
  candidate_id: z.string().max(64).min(1, "Choose a candidate"), role_id: id, round: s().min(1), starts_at: z.iso.datetime({ offset: true, message: "Choose a date and time" }),
  duration: z.number().int().min(10).max(480), interviewer: s(), meeting_link: url, resume_link: url, status: z.enum(INTERVIEW_STATUSES), notes: s(3000),
});

export const ENTITIES = {
  roles: { create: role.partial().required({ title: true }), update: role.partial() },
  candidates: { create: candidate.partial().required({ name: true }), update: candidate.partial() },
  outreach: { create: outreach, update: outreach.partial() },
  scorecards: { create: scorecard, update: scorecard.partial() },
  interviews: { create: interview.partial().required({ candidate_id: true, round: true, starts_at: true }), update: interview.partial() },
} as const;
export type Entity = keyof typeof ENTITIES;

export const sourcingInput = z.object({
  title: s().min(1, "Add a role title"), skills: strings(15), min_exp: z.number().min(0).max(50), max_exp: z.number().min(0).max(50),
  locations: strings(10), companies: strings(15), colleges: strings(15), exclude: strings(15),
});
export const outreachInput = z.object({
  candidateId: id, roleId: id, name: s().min(1, "Add a candidate name"), company: s(), title: s(), skills: strings(20), highlight: s(600), roleTitle: s(),
  channel: z.enum(CHANNELS), stage: z.enum(OUTREACH_STAGES), tone: z.enum(TONES), when: s(), meetingLink: url, note: s(1000), variant: z.number().int().min(0).max(1000),
});
export const kitInput = z.object({ roleId: z.string().max(64), candidateId: id, round: z.enum(ROUNDS) });
export const briefInput = z.object({ candidateId: z.string().max(64), roleId: z.string().max(64), round: z.enum(ROUNDS) });
export const jdInput = z.object({ title: s().min(1, "Add a role title"), level: s(), team: s(), location: s(), ctc: s(), track: z.enum(TRACKS), notes: s(12_000) });
export const screenInput = z.object({ roleId: z.string().max(64), text: s(60_000).optional(), candidateId: z.string().max(64).optional() });
export const settingsInput = z.object({ company: s(), recruiter: s() });
export const dataInput = z.object({ action: z.enum(["clear-sample", "restore-sample", "clear-all"]) });

const aiFields = { provider: z.enum(PROVIDER_IDS), base: url, model: s(120), key: s(500).refine((v) => /^[\x21-\x7e]*$/.test(v), "The API key has characters that keys do not use") };
export const aiInput = z.discriminatedUnion("action", [
  z.object({ action: z.literal("save"), ...aiFields }), z.object({ action: z.literal("test"), ...aiFields }),
  z.object({ action: z.literal("mode"), mode: z.enum(["live", "builtin"]) }), z.object({ action: z.literal("remove") }),
]);

const ids = z.string().max(64);
export const copilotInput = z.object({
  question: s(2000).min(1, "Type a question"), timeZone: s(60),
  history: z.array(z.object({ role: z.enum(["user", "assistant"]), text: z.string().max(6000) })).max(8),
  context: z.object({
    candidateIds: z.array(ids).max(20), roleId: ids.nullable(), intent: s(30),
    draft: z.object({ candidateId: ids, channel: z.enum(CHANNELS), stage: z.enum(OUTREACH_STAGES), tone: z.enum(TONES), variant: z.number().int().min(0).max(1000), when: s() }).nullable(),
  }).nullable(),
});

// A backup can come from an edited file, so every row is checked again before it is written.
const t = (max = 20_000) => z.string().max(max).default("");
const link = z.string().max(2000).default("").transform((v) => (/^https?:\/\//i.test(v) ? v : ""));
const texts = z.array(z.string().max(5000)).max(500).default([]);
const num = z.number().finite().default(0);
const stamp = z.iso.datetime({ offset: true }).optional().transform((v) => v ?? new Date().toISOString());
const common = { id: ids.min(1), is_sample: z.boolean().default(false), created_at: stamp };
const engine = z.enum(["builtin", "llm"]).catch("builtin");
const hits = z.array(z.object({ skill: t(), note: t() })).max(100).default([]);
const analysisRow = z.object({
  score: num, verdict: z.enum(["Strong match", "Good match", "Partial match", "Weak match"]), summary: t(), engine,
  breakdown: z.array(z.object({ key: z.enum(["must", "good", "experience", "education"]), label: t(), score: num, weight: num, detail: t() })).max(10),
  matched: hits, partial: hits, missing: texts, goodMatched: texts, goodMissing: texts, strengths: texts, gaps: texts, flags: texts, highlights: texts,
});
const ref = ids.nullable().default(null);
export const BACKUP_ROWS = {
  settings: z.object({ key: z.enum(["company", "recruiter"]), value: t(200) }),
  roles: z.object({ ...common, title: z.string().min(1).max(500), level: t(), team: t(), location: t(), track: z.enum(TRACKS), ctc: t(), min_exp: num, max_exp: num, education: t(), overview: t(), responsibilities: texts, must_have: texts, good_to_have: texts, status: z.enum(ROLE_STATUSES).catch("Open") }),
  candidates: z.object({
    ...common, name: z.string().min(1).max(500), email: t(), phone: t(), role_id: ref, track: z.enum(TRACKS), college: t(), college_tier: t(), source: t(), origin: t(), in_pipeline: z.boolean().default(false), stage, decision: z.enum(DECISIONS),
    current_company: t(), current_title: t(), experience: num, ctc: t(), expected_ctc: t(), notice_period: t(), location: t(), skills: texts, profile_url: link, resume_url: link, resume_text: t(500_000), notes: t(), score: z.number().int().nullable().default(null), analysis: analysisRow.nullable().default(null), updated_at: stamp,
  }),
  resume_files: z.object({ candidate_id: ids, filename: t(300), mime: z.enum(["application/pdf", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "text/plain"]), data: z.base64().max(6_000_000) }),
  outreach: z.object({ ...common, candidate_id: ref, role_id: ref, candidate_name: t(), role_title: t(), channel: z.enum(CHANNELS), stage: z.enum(OUTREACH_STAGES), tone: z.enum(TONES), subject: t(), body: t() }),
  scorecards: z.object({ ...common, candidate_id: ref, role_id: ref, candidate_name: t(), role_title: t(), round: z.enum(ROUNDS), interviewer: t(), kit: scorecard.shape.kit, ratings: scorecard.shape.ratings, notes: t(), overall: num, recommendation: z.enum(["Strong Hire", "Hire", "No Hire"]) }),
  interviews: z.object({ ...common, candidate_id: ref, role_id: ref, round: t(), starts_at: z.iso.datetime({ offset: true }), duration: z.number().int().min(1).max(1440), interviewer: t(), meeting_link: link, resume_link: link, status: z.enum(INTERVIEW_STATUSES), notes: t() }),
} as const;
export type BackupTable = keyof typeof BACKUP_ROWS;
const importId = z.string().regex(/^[\w-]{10,64}$/);
export const restoreInput = z.discriminatedUnion("action", [
  z.object({ action: z.literal("part"), importId, unit: z.number().int().min(0).max(5000), slice: z.number().int().min(0).max(100), kind: z.enum(Object.keys(BACKUP_ROWS) as [BackupTable, ...BackupTable[]]), payload: z.string().min(1).max(1_100_000) }),
  z.object({ action: z.literal("apply"), importId, parts: z.number().int().min(1).max(5000), mode: z.enum(["merge", "replace"]) }),
]);
