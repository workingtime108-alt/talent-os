import type { Analysis, Role, SkillHit } from "../types";
import { degreesIn, type Resume } from "./parse";
import { canonical, domainsIn, findSkill, keywords } from "./skills";

type RoleLike = Pick<Role, "title" | "track" | "min_exp" | "max_exp" | "education" | "overview" | "responsibilities" | "must_have" | "good_to_have">;

export const WEIGHTS = { must: 45, good: 15, experience: 25, education: 15 } as const;
const LABELS = { must: "Must-have skills", good: "Good-to-have skills", experience: "Experience fit", education: "Education & domain" } as const;
export const list = (a: string[], max = 4) => {
  const s = a.slice(0, max);
  return s.length < 2 ? (s[0] ?? "") : `${s.slice(0, -1).join(", ")} and ${s.at(-1)}`;
};
export const yrs = (n: number) => `${Number(n.toFixed(1))} ${n === 1 ? "year" : "years"}`;
const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));

export const verdict = (s: number): Analysis["verdict"] => (s >= 78 ? "Strong match" : s >= 62 ? "Good match" : s >= 42 ? "Partial match" : "Weak match");

export function totalScore(breakdown: Analysis["breakdown"]): number {
  const active = breakdown.filter((b) => b.weight > 0);
  const total = active.reduce((n, b) => n + b.score * b.weight, 0) / Math.max(1, active.reduce((n, b) => n + b.weight, 0));
  const must = breakdown.find((b) => b.key === "must");
  // Missing most of the must-haves cannot be bought back with tenure or pedigree.
  return clamp(must && must.weight > 0 && must.score < 40 ? Math.min(total, 52) : total);
}

function scoreSkills(terms: string[], r: Resume) {
  const matched: SkillHit[] = [], partial: SkillHit[] = [], missing: string[] = [];
  const skillsAt = r.sections.skills ? r.text.indexOf(r.sections.skills.split("\n")[0]) : -1;
  const inSkillsList = (i: number) => skillsAt >= 0 && i >= skillsAt && i < skillsAt + r.sections.skills.length + 2;
  let points = 0;
  for (const term of terms) {
    const { mentions, partial: via } = findSkill(r.text, term);
    if (mentions.length) {
      const applied = mentions.filter((i) => !inSkillsList(i)).length;
      const name = canonical(term) ?? term;
      const where = r.jobs.find((j) => findSkill(`${j.title}\n${j.bullets.join("\n")}`, name).mentions.length);
      points += applied > 0 ? 1 : 0.8;
      matched.push({
        skill: term,
        note: where ? `Used${where.company ? ` at ${where.company}` : " on the job"}${mentions.length > 1 ? `, ${mentions.length} mentions` : ""}` : applied ? "Mentioned outside the skills list" : "Only in the skills list, no usage shown",
      });
    } else if (via) {
      points += 0.45;
      partial.push({ skill: term, note: `Related: ${via}` });
    } else missing.push(term);
  }
  return { matched, partial, missing, score: terms.length ? clamp((points / terms.length) * 100) : 0 };
}

function titleOverlap(role: string, titles: string[]): number {
  const want = new Set(keywords(role));
  if (!want.size || !titles.length) return 0;
  return Math.max(...titles.map((t, i) => (keywords(t).filter((w) => want.has(w)).length / want.size) * (i === 0 ? 1 : 0.85)));
}

function experienceFit(role: RoleLike, r: Resume) {
  if (role.track === "campus") {
    const interned = r.jobs.some((j) => j.intern) || /\bintern(ship)?\b/i.test(r.text);
    const projects = !!r.sections.projects || /\bprojects?\b/i.test(r.text);
    const leads = /\b(captain|president|coordinator|secretary|head of|led|founder|core team)\b/i.test(r.text);
    const over = r.experience > Math.max(role.max_exp, 1) + 1;
    const have = [interned && "internship", projects && "projects", leads && "leadership roles"].filter(Boolean) as string[];
    return { score: clamp(40 + (interned ? 30 : 0) + (projects ? 18 : 0) + (leads ? 12 : 0) - (over ? 30 : 0)), detail: have.length ? `Shows ${list(have)}` : "No internship, project or leadership evidence found", title: 0 };
  }
  const { min_exp: min } = role;
  const max = Math.max(role.max_exp, min);
  const y = r.experience;
  let fit = 100, detail = `${yrs(y)} against ${min}${max > min ? `–${max}` : "+"} required`;
  if (y === 0) [fit, detail] = [15, "No dated work history found"];
  else if (y < min) fit = 100 - ((min - y) / Math.max(min, 1)) * 140;
  else if (max > min && y > max) fit = Math.max(50, 100 - (y - max) * 9);
  const title = titleOverlap(role.title, r.jobs.length ? r.jobs.map((j) => j.title) : [r.text.split("\n").slice(0, 4).join(" ")]);
  if (title >= 0.5) detail += "; has held a similar title";
  return { score: clamp(Math.max(0, fit) * 0.75 + Math.min(1, title * 1.25) * 25), detail, title };
}

function educationFit(role: RoleLike, r: Resume) {
  const wanted = degreesIn(role.education);
  const have = r.degrees;
  const TECH = ["BTech/BE", "MTech", "MCA", "BSc/BCA", "MS/MSc", "PhD"];
  let edu: number, note: string;
  if (!wanted.length) [edu, note] = have.length ? [90, `Holds ${have[0]}`] : [60, "No degree found"];
  else if (have.some((d) => wanted.includes(d))) [edu, note] = [100, `Holds ${have.find((d) => wanted.includes(d))}, as asked`];
  else if (have.length && wanted.some((d) => TECH.includes(d)) && have.some((d) => TECH.includes(d))) [edu, note] = [75, `Holds ${have[0]}, adjacent to ${wanted[0]}`];
  else if (have.length) [edu, note] = [45, `Holds ${have[0]}; role asks for ${wanted.join(" / ")}`];
  else [edu, note] = [25, "No degree found"];
  if (role.track === "campus" || /tier|premier|iit|iim|top/i.test(role.education)) {
    const bonus = { IIT: 100, IIM: 100, "Tier 1": 92, "Tier 2": 78, "Tier 3": 62 }[r.collegeTier] ?? 50;
    edu = edu * 0.6 + bonus * 0.4;
    if (r.college) note += `, ${r.college}`;
  }
  const want = domainsIn([role.title, role.overview, ...role.responsibilities].join("\n"));
  const got = domainsIn(r.text);
  const shared = want.filter((d) => got.includes(d));
  if (role.track === "campus" || !want.length) return { score: clamp(edu), detail: note, shared };
  return { score: clamp(edu * 0.6 + (shared.length ? 100 : 30) * 0.4), detail: `${note}; ${shared.length ? `${list(shared)} exposure` : `no ${want[0]} exposure`}`, shared };
}

function redFlags(role: RoleLike, r: Resume): string[] {
  const flags: string[] = [];
  if (r.statedExperience !== null && r.datedExperience > 0 && Math.abs(r.statedExperience - r.datedExperience) > 1.5) {
    flags.push(`States ${yrs(r.statedExperience)} of experience, but the dated jobs add up to ${yrs(r.datedExperience)}`);
  }
  const jobs = r.jobs.filter((j) => !j.intern).sort((a, b) => a.start - b.start);
  let end = jobs[0]?.end ?? 0;
  for (const j of jobs.slice(1)) {
    if (j.start - end > 5) flags.push(`Gap of about ${j.start - end - 1} months before joining ${j.company || "the next role"}`);
    end = Math.max(end, j.end);
  }
  const short = jobs.filter((j) => !j.current && j.end - j.start + 1 < 15);
  if (short.length >= 2) flags.push(`${short.length} stints shorter than 15 months (${list(short.map((j) => j.company).filter(Boolean))})`);
  if (/\b(90|3 months|60|2 months)\b/i.test(r.notice)) flags.push(`Notice period: ${r.notice}`);
  if (role.track === "lateral" && !r.highlights.some((h) => /\d/.test(h))) flags.push("No measurable outcomes in the resume");
  return flags.slice(0, 5);
}

export function matchResume(role: RoleLike, r: Resume): Analysis {
  const must = scoreSkills(role.must_have, r), good = scoreSkills(role.good_to_have, r);
  const exp = experienceFit(role, r), edu = educationFit(role, r);
  const count = (s: typeof must, n: number) => (n ? `${s.matched.length} of ${n} found${s.partial.length ? `, ${s.partial.length} related` : ""}` : "None listed in the JD");
  const breakdown: Analysis["breakdown"] = [
    { key: "must", score: must.score, detail: count(must, role.must_have.length), weight: role.must_have.length ? WEIGHTS.must : 0, label: LABELS.must },
    { key: "good", score: good.score, detail: count(good, role.good_to_have.length), weight: role.good_to_have.length ? WEIGHTS.good : 0, label: LABELS.good },
    { key: "experience", score: exp.score, detail: exp.detail, weight: WEIGHTS.experience, label: LABELS.experience },
    { key: "education", score: edu.score, detail: edu.detail, weight: WEIGHTS.education, label: LABELS.education },
  ];
  const score = totalScore(breakdown);

  const strengths: string[] = [], gaps: string[] = [];
  const proven = must.matched.filter((m) => m.note.startsWith("Used"));
  if (proven.length) strengths.push(`Hands-on with ${list(proven.map((m) => m.skill))}`);
  else if (must.matched.length) strengths.push(`Lists ${list(must.matched.map((m) => m.skill))}`);
  if (exp.score >= 80) strengths.push(role.track === "campus" ? exp.detail : `Experience in range: ${exp.detail}`);
  if (r.highlights[0] && /\d/.test(r.highlights[0])) strengths.push(r.highlights[0]);
  if (edu.shared.length && role.track === "lateral") strengths.push(`Has worked in ${list(edu.shared)}`);
  if (role.track === "campus" && edu.score >= 85) strengths.push(edu.detail);
  if (good.matched.length) strengths.push(`Also brings ${list(good.matched.map((m) => m.skill))}`);
  if (must.missing.length) gaps.push(`No evidence of ${list(must.missing, 5)}`);
  if (must.partial.length) gaps.push(`Only related experience for ${list(must.partial.map((p) => p.skill))}`);
  const unused = must.matched.filter((m) => m.note.startsWith("Only"));
  if (unused.length) gaps.push(`${list(unused.map((m) => m.skill))} listed but not shown in any role`);
  if (role.track === "lateral" && r.experience > 0 && r.experience < role.min_exp) gaps.push(`${yrs(Number((role.min_exp - r.experience).toFixed(1)))} short of the minimum experience`);
  if (role.track === "lateral" && role.max_exp > role.min_exp && r.experience > role.max_exp + 1) gaps.push("More senior than the band; check level and pay expectations");
  if (edu.score < 60) gaps.push(edu.detail);

  const v = verdict(score);
  const job = r.jobs[0];
  const who = role.track === "campus" ? (r.college ? `${r.degrees[0] ?? "Graduate"} from ${r.college}` : "Fresher")
    : `${job?.title || "Professional"}${job?.company ? ` at ${job.company}` : ""}${r.experience ? ` with ${yrs(r.experience)} of experience` : ""}`;
  const summary = `${who}. ${v} for ${role.title}: ${must.matched.length} of ${role.must_have.length} must-have skills found${must.missing.length ? `, with ${list(must.missing, 3)} missing` : ""}.`;
  return {
    score, verdict: v, breakdown, matched: must.matched, partial: [...must.partial, ...good.partial], missing: must.missing,
    goodMatched: good.matched.map((m) => m.skill), goodMissing: good.missing,
    strengths: strengths.slice(0, 5), gaps: gaps.slice(0, 5), flags: redFlags(role, r), highlights: r.highlights, summary, engine: "builtin",
  };
}
