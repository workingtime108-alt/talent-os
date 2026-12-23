import type { Channel, OutreachStage, Role, Tone } from "../types";
import { list } from "./match";

export type OutreachInput = {
  name: string; company: string; title: string; experience: number; college: string; skills: string[]; highlight: string;
  role: Pick<Role, "title" | "location" | "team" | "ctc" | "track" | "must_have" | "responsibilities" | "overview">;
  channel: Channel; stage: OutreachStage; tone: Tone;
  when: string; meetingLink: string; hiringCompany: string; recruiter: string; note: string; variant: number;
};

const PAST = /^(led|built|designed|developed|reduced|increased|improved|launched|delivered|owned|drove|created|managed|scaled|automated|achieved|closed|grew|migrated|implemented|hired|won|optimi[sz]ed|cut|established|negotiated|trained|deployed|architected|mentored|introduced|partnered|ran|set up|raised|secured|organi[sz]ed|analy[sz]ed)\b/i;
const lower = (s: string) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);
const an = (s: string) => (/^[aeiou]/i.test(s) ? `an ${s}` : `a ${s}`);

function trimClause(s: string, max: number): string {
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  const at = Math.max(cut.lastIndexOf(", "), cut.lastIndexOf(" by "), cut.lastIndexOf(" across "), cut.lastIndexOf(" using "), cut.lastIndexOf(" and "));
  return cut.slice(0, at > 40 ? at : cut.lastIndexOf(" ")).replace(/[,;]$/, "");
}

export function writeOutreach(i: OutreachInput): { subject: string; body: string } {
  const first = i.name.trim().split(/\s+/)[0] || "there";
  const { role, tone } = i;
  const campus = role.track === "campus";
  const at = i.hiringCompany ? ` at ${i.hiringCompany}` : "";
  const me = i.recruiter ? `${i.recruiter}${i.hiringCompany ? `, ${i.hiringCompany}` : ""}` : i.hiringCompany ? `Talent team, ${i.hiringCompany}` : "Talent Acquisition team";
  const pick = <T,>(a: T[]) => a[i.variant % a.length];
  const short = i.channel === "WhatsApp";

  const shared = i.skills.filter((s) => role.must_have.some((m) => m.toLowerCase().includes(s.toLowerCase()) || s.toLowerCase().includes(m.toLowerCase())));
  const strengths = (shared.length ? shared : i.skills).slice(0, 3);
  const deed = i.highlight && PAST.test(i.highlight) ? lower(trimClause(i.highlight, short ? 80 : 150)) : "";
  const where = i.company ? ` at ${i.company}` : campus && i.college ? ` at ${i.college}` : "";
  const hook = deed
    ? pick([`I read that${where ? `${where},` : ""} you ${deed}. That caught my attention.`, `Your work${where} stood out to me, especially that you ${deed}.`])
    : i.title && i.company ? pick([`Your work as ${an(i.title)} at ${i.company} stood out to me.`, `I came across your profile and liked what you have done as ${an(i.title)} at ${i.company}.`])
    : i.college ? `Your profile from ${i.college} stood out to me.` : "I came across your profile and wanted to reach out.";
  const work = role.responsibilities.slice(0, 2).map((r) => lower(trimClause(r.replace(/[.;]$/, ""), 110)));
  const does = work.length ? `You would ${work.join(", and ")}.` : role.overview.split(/(?<=\.)\s/)[0] ?? "";
  const fit = strengths.length ? `Your experience with ${list(strengths)} is what the team is looking for.` : "Your background looks close to what the team needs.";
  const place = role.location ? `, based in ${role.location}` : "";
  const team = role.team ? ` in the ${role.team.replace(/\s+team$/i, "")} team` : "";
  const note = i.note.trim();
  const when = i.when || "";

  const parts: string[] = [];
  let subject = "";
  switch (i.stage) {
    case "Initial Outreach":
      subject = pick([`${role.title}${at}`, `${first}, a ${role.title} role${at} you may like`]);
      if (tone === "Crisp" || short) parts.push(`${hook} I am hiring ${an(role.title)}${at}${place}.`, fit, note, "Would you be open to a 15-minute call this week?");
      else if (tone === "Executive") parts.push(hook, `We are appointing ${an(role.title)}${team}${at}${place}. ${does}`, fit, note, "If the timing is right, I would welcome a brief, confidential conversation. Please share a time that suits you.");
      else parts.push(hook, `I am hiring for ${an(role.title)} role${team}${at}${place}. ${does}`, fit, note, "Would you be up for a 15-minute chat this week? If now is not the right time, that is completely fine, and I would still be glad to stay in touch.");
      break;
    case "Interview Invite":
      subject = `Interview invitation: ${role.title}${at}`;
      parts.push(
        tone === "Crisp" || short ? `We would like to interview you for the ${role.title} role${at}.` : `Thank you for your interest in the ${role.title} role${at}. ${strengths.length ? `The team liked your experience with ${list(strengths)} and would` : "The team would"} like to meet you.`,
        when ? `Proposed time: ${when}${i.meetingLink ? `\nMeeting link: ${i.meetingLink}` : ""}` : "Please share two or three slots that work for you over the next few days.",
        short ? "" : `Expect a conversation about your recent work${deed ? `, including how you ${deed}` : ""}. There is nothing special to prepare.`,
        note, when ? "Please confirm if this works, or suggest another time." : "",
      );
      break;
    case "Follow-up":
      subject = `Following up: ${role.title}${at}`;
      parts.push(
        tone === "Crisp" || short ? `Following up on my note about the ${role.title} role${at}.` : `I wanted to follow up on my earlier message about the ${role.title} role${at}. I know things get busy.`,
        short ? "" : strengths.length ? `I am reaching out again because your experience with ${list(strengths)}${where ? ` ${where.trim()}` : ""} fits this role well. ${tone === "Crisp" ? "" : does}`.trim() : does,
        note, tone === "Executive" ? "If it is of interest, I can work around your calendar. If not, a one-line reply is enough and I will not follow up again." : "Are you open to a quick call? A simple yes or no works too.",
      );
      break;
    case "Shortlist Update":
      subject = `You are shortlisted: ${role.title}${at}`;
      parts.push(
        `${tone === "Warm" ? "Good news! " : ""}You have been shortlisted for the ${role.title} role${at}.`,
        short ? "" : strengths.length ? `The team was impressed by your experience with ${list(strengths)}${deed && tone !== "Crisp" ? `, and by how you ${deed}` : ""}.` : "The team was impressed by your profile.",
        note, when ? `Your next conversation is planned for ${when}.` : "I will share the interview details shortly.",
        campus ? "Please keep your college ID and latest marksheet handy." : "Meanwhile, please confirm your current notice period and any dates you are unavailable.",
      );
      break;
    case "Offer Nudge":
      subject = `Your offer: ${role.title}${at}`;
      parts.push(
        tone === "Executive" ? `I am writing about your offer for the ${role.title} role${at}. The team is keen to have you on board.` : `I wanted to check in on your offer for the ${role.title} role${at}. ${tone === "Warm" ? "Everyone who met you is excited about you joining." : "The team is keen to have you join."}`,
        short || tone === "Crisp" ? "" : does ? `As a reminder of what you would be taking on: ${lower(does)}` : "",
        note, `If you have questions about the role, the package or the joining date, I am happy to talk them through${when ? `, and I am free on ${when}` : ""}. ${tone === "Crisp" ? "Could you share your decision, or what you still need to decide?" : "Could you let me know where you stand?"}`,
      );
  }
  const hi = short ? `Hi ${first},` : tone === "Executive" ? `Dear ${first},` : `Hi ${first},`;
  const intro = short || (i.channel === "LinkedIn InMail" && tone === "Crisp") ? "" : tone === "Warm" && i.stage === "Initial Outreach" ? "I hope you are doing well." : "";
  const bye = short ? `- ${me}` : `${tone === "Warm" ? "Warm regards" : tone === "Executive" ? "Sincerely" : "Regards"},\n${me}`;
  const text = parts.map((p) => p.trim()).filter(Boolean);
  const body = short ? [`${hi} ${text[0]}`, ...text.slice(1)].join("\n\n") + `\n\n${bye}` : [hi, [intro, text[0]].filter(Boolean).join(" "), ...text.slice(1), bye].join("\n\n");
  return { subject: short ? "" : subject, body };
}
