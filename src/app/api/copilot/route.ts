import { z } from "zod";
import { answer, snapshot, type CopilotData } from "@/lib/engine/copilot";
import { jdText } from "@/lib/jd-text";
import { ask } from "@/lib/llm";
import { copilotInput } from "@/lib/schemas";
import { body, getSettings, listAll, route } from "@/lib/server";
import type { Candidate, CopilotAnswer, Interview, Outreach, Role, Scorecard } from "@/lib/types";

export const maxDuration = 60;
const items = z.array(z.string().min(1).max(500)).min(2).max(12);
const reply = z.object({
  answer: z.string().min(1).max(5000), message: z.object({ subject: z.string().max(300).default(""), body: z.string().min(20).max(6000) }).nullish().catch(null),
  questions: z.array(z.object({ question: z.string().min(10).max(1000), good: z.string().min(5).max(1000) })).min(3).max(14).nullish().catch(null),
  jd: z.object({ overview: z.string().min(20).max(2500), responsibilities: items, must_have: items, good_to_have: items }).nullish().catch(null),
});
const zone = (tz: string) => { try { new Intl.DateTimeFormat("en", { timeZone: tz }); return tz || "Asia/Kolkata"; } catch { return "Asia/Kolkata"; } };

export const POST = route(async (request, viewer): Promise<CopilotAnswer> => {
  const i = await body(request, copilotInput);
  const [roles, candidates, outreach, scorecards, interviews, settings] = await Promise.all([
    listAll<Role>("roles"), listAll<Candidate>("candidates"), listAll<Outreach>("outreach"), listAll<Scorecard>("scorecards"), listAll<Interview>("interviews"), getSettings(viewer),
  ]);
  // Rows come back with Date objects; the engine works on the same JSON the browser gets.
  const data = JSON.parse(JSON.stringify({ roles, candidates, outreach, scorecards, interviews, settings })) as CopilotData;
  const now = new Date(), timeZone = zone(i.timeZone);
  const { known, ...base } = answer(data, { question: i.question, context: i.context, now, timeZone });
  // The exact list of changes must be the text the recruiter confirms, so a model never rewrites it.
  if (base.blocks.some((b) => b.type === "change")) return base;

  const drafts = base.blocks.filter((b) => b.type === "draft"), jd = base.blocks.find((b) => b.type === "jd"), asks = base.blocks.some((b) => b.type === "questions");
  const extra = [
    drafts.length === 1 && `"message":{"subject","body"} with an improved version of the draft for ${drafts[0].spec.channel}, in a ${drafts[0].spec.tone.toLowerCase()} tone${drafts[0].spec.channel === "WhatsApp" ? ", under 70 words and with an empty subject" : ", under 170 words"}, that follows the recruiter's request and never mentions scores or pay`,
    asks && '"questions":[{"question","good"}] with about 10 interview questions, where "good" says what a strong answer includes. Never ask about age, marriage, family, religion, caste or health',
    jd && '"jd":{"overview","responsibilities":[],"must_have":[],"good_to_have":[]} with an improved job description in inclusive language',
  ].filter(Boolean);
  const live = await ask(reply, `You are the assistant inside TalentOS, a recruiting workspace. Answer the recruiter's question in "answer": short, plain text, with "- " for lists and ** for bold only.
Use only facts found in the data. If the data does not have the answer, say so. "workspace_result" was computed from the database, so its numbers are correct and its cards are shown under your answer; do not repeat long lists from it.
You cannot send messages, change stages or schedule anything, so never say that you did. The stage "Shortlisted" also covers people others call waitlisted; never use the word "waitlist".
Return {"answer":"..."}${extra.length ? ` and also ${extra.join("; and ")}` : ""}.`, {
    question: i.question, conversation: i.history.map((h) => ({ ...h, text: h.text.slice(0, 1200) })),
    workspace_result: known ? { text: base.text, items: base.blocks.filter((b) => ["table", "draft", "text"].includes(b.type)) } : "The built-in engine did not recognise this question. Answer from the workspace data.",
    workspace: snapshot(data, base.context.candidateIds, now, timeZone),
  });
  if (!live) return base;
  const blocks = base.blocks.map((b) => {
    if (b.type === "draft" && drafts.length === 1 && live.message) return { ...b, body: live.message.body, subject: b.spec.channel === "WhatsApp" ? "" : live.message.subject || b.subject };
    if (b.type === "questions" && live.questions) return { ...b, items: live.questions };
    if (jd && live.jd && b.type === "jd") return { ...b, role: { ...b.role, ...live.jd } };
    if (jd && live.jd && b.type === "text") return { ...b, text: jdText({ ...jd.role, ...live.jd }) };
    return b;
  });
  return { ...base, text: live.answer, blocks, engine: "llm" };
});
