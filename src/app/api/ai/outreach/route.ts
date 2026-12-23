import { z } from "zod";
import { writeOutreach } from "@/lib/engine/outreach";
import { ask } from "@/lib/llm";
import { outreachInput } from "@/lib/schemas";
import { body, getCandidate, getRole, getSettings, route } from "@/lib/server";

export const maxDuration = 60;
const reply = z.object({ subject: z.string().max(300), body: z.string().min(20).max(6000) });

export const POST = route(async (request, viewer) => {
  const i = await body(request, outreachInput);
  const [c, saved, settings] = await Promise.all([i.candidateId ? getCandidate(i.candidateId) : null, i.roleId ? getRole(i.roleId) : null, getSettings(viewer)]);
  const role = saved ?? { title: i.roleTitle || "open", location: "", team: "", ctc: "", track: "lateral" as const, must_have: [], responsibilities: [], overview: "" };
  const input = {
    name: i.name, company: i.company, title: i.title, experience: c?.experience ?? 0, college: c?.college ?? "", skills: i.skills, highlight: i.highlight, role,
    channel: i.channel, stage: i.stage, tone: i.tone, when: i.when, meetingLink: i.meetingLink, hiringCompany: settings.company, recruiter: settings.recruiter, note: i.note, variant: i.variant,
  };
  const base = writeOutreach(input);
  const live = await ask(reply,
    `Write one recruiting message. Channel: ${i.channel}. Purpose: ${i.stage}. Tone: ${i.tone}. Return {"subject":"","body":""}.
${i.channel === "WhatsApp" ? "Under 70 words, empty subject." : i.channel === "Email" ? "Under 170 words." : "Under 130 words."} Mention one specific thing from the candidate's background. Never mention scores, screening or their pay. Sign off with the recruiter's name if given. End with one clear ask.`,
    { candidate: { name: i.name, company: i.company, title: i.title, college: input.college, skills: i.skills, highlight: i.highlight }, role: { title: role.title, team: role.team, location: role.location, responsibilities: role.responsibilities, overview: role.overview }, context: { hiring_company: settings.company, recruiter: settings.recruiter, interview_time: i.when, meeting_link: i.meetingLink, note: i.note, version: i.variant } });
  return live ? { ...live, subject: i.channel === "WhatsApp" ? "" : live.subject, engine: "llm" } : { ...base, engine: "builtin" };
});
