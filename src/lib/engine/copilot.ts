import { jdText } from "../jd-text";
import { STAGES, type Candidate, type CandidatePatch, type Channel, type CopilotAnswer, type CopilotBlock, type CopilotContext, type DraftSpec, type Interview, type OutreachStage, type Role, type Round, type Stage, type Tone, type Workspace } from "../types";
import { buildBrief, buildKit } from "./interview";
import { buildJd } from "./jd";
import { list, verdict, yrs } from "./match";
import { writeOutreach } from "./outreach";
import { CITY } from "./parse";
import { canonical, extractSkills } from "./skills";
import { buildSearches, expandPlaces } from "./sourcing";

export type CopilotData = Pick<Workspace, "roles" | "candidates" | "outreach" | "scorecards" | "interviews" | "settings">;
export type CopilotInput = { question: string; context: CopilotContext | null; now: Date; timeZone: string };
type Result = Partial<Omit<CopilotAnswer, "engine" | "context">> & { text: string; context?: Partial<CopilotContext> };

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "–");
const words = (s: string) => s.toLowerCase().match(/[a-z][a-z'’]*/g) ?? [];
const depth = (c: Candidate) => STAGES.indexOf(c.stage);
const byScore = (a: Candidate, b: Candidate) => (b.score ?? -1) - (a.score ?? -1);
const isShortlisted = (c: Candidate) => c.decision !== "Rejected" && (c.decision === "Shortlisted" || c.stage === "Shortlisted");
const isUpcoming = (i: Interview) => i.status === "Scheduled" || i.status === "Rescheduled";

// ---------- Who and what the question names ----------

const GENERIC = new Set("senior junior lead staff principal associate assistant manager engineer developer executive specialist analyst officer head intern business partner role new open of and the for in".split(" "));
const ROLE_ALIASES: [RegExp, string][] = [
  [/\bhrbp\b/gi, "hr business partner"], [/\bback[\s-]?end\b|\bsde\b/gi, "backend"], [/\bfront[\s-]?end\b/gi, "frontend"], [/\bfull[\s-]?stack\b/gi, "fullstack"],
  [/\bpms?\b(?!\s*(?:today|tomorrow|ist))(?<!\d\s*pm)/gi, "product manager"], [/\bdata scientists?\b|\bds\b/gi, "data scientist"], [/\bGETs?\b/g, "graduate engineer trainee"], [/\bMTs?\b/g, "management trainee"],
];
// Round names contain words that also appear in role titles.
const ROUND_WORDS = /\b(?:hr|manager|hiring manager|managerial|technical|campus)\s+(?:screening|screen|round|interviews?)\b|\bhiring managers?\b/gi;
const roleTokens = (s: string) => words(ROLE_ALIASES.reduce((t, [re, to]) => t.replace(re, to), s)).map((w) => w.replace(/^(\w{4,})s$/, "$1"));

function findRoles(q: string, roles: Role[]): Role[] {
  const asked = new Set(roleTokens(q.replace(ROUND_WORDS, " ")));
  const titles = roles.map((role) => ({ role, tokens: [...new Set(roleTokens(role.title))] }));
  const scored = titles.map(({ role, tokens }) => {
    const hits = tokens.filter((t) => asked.has(t));
    const strong = hits.filter((t) => !GENERIC.has(t));
    return { role, score: strong.length + hits.length * 0.2 + (hits.length === tokens.length ? 0.5 : 0), ok: strong.length > 0 || (hits.length > 1 && hits.length === tokens.length) };
  }).filter((x) => x.ok);
  const best = Math.max(0, ...scored.map((x) => x.score));
  const top = scored.filter((x) => x.score === best).map((x) => x.role);
  const open = top.filter((r) => r.status === "Open");
  return open.length ? open : top;
}

const NOT_NAMES = new Set("a an the and or of to for with about on in at by from is are was were be do does did can could will would should have has had me my we us our you your it its this that these those who what when where which why how show list find get give tell see any all every everyone everybody anyone someone some more most best top first last next new open ready please just also only now today tomorrow yesterday week month day days time draft write compose send message messages email mail whatsapp linkedin inmail invite invitation interview interviews interviewer candidate candidates person people profile resume resumes role roles job jobs team teams stage stages funnel pipeline hiring status score scores scorecard scorecards shortlist shortlisted reject rejected move hold offer offered offers accepted joined applied assessment round rounds question questions brief search string strings boolean compare between versus summary summarise summarize update follow followup nudge outreach pending review need needs year years experience notice period skills skill him her them he she they his their make made create prepare prep generate schedule scheduled set up mark put into back manager engineer developer data product sales backend frontend senior junior technical functional screening hr campus lateral company work works working available immediately naukri github referral source sources college colleges reminder note thanks hello hi ok okay yes no not one two three".split(" "));

function distance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diag = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) [diag, row[j]] = [row[j], Math.min(row[j] + 1, row[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1))];
  }
  return row[b.length];
}

type People = { found: Candidate[]; unclear: { word: string; options: Candidate[] } | null };
function findPeople(q: string, all: Candidate[], fuzzy = false): People {
  const tokens = words(q).map((w) => w.replace(/['’]s?$/, ""));
  const parts = new Map(all.map((c) => [c, words(c.name).filter((w) => w.length > 1)]));
  const at = new Map<Candidate, number>();
  const used = new Set<string>();
  for (const [c, name] of parts) {
    if (!name.length) continue;
    const i = tokens.findIndex((_, k) => name.every((n, j) => tokens[k + j] === n));
    if (i >= 0 && (name.length > 1 || !NOT_NAMES.has(name[0]))) { at.set(c, i); name.forEach((n) => used.add(n)); }
  }
  let unclear: People["unclear"] = null;
  tokens.forEach((t, i) => {
    if (t.length < 3 || used.has(t) || NOT_NAMES.has(t)) return;
    let hits = all.filter((c) => parts.get(c)!.includes(t));
    if (!hits.length && fuzzy && t.length > 4) hits = all.filter((c) => parts.get(c)!.some((n) => n.length > 4 && n[0] === t[0] && distance(n, t) === 1));
    if (hits.length === 1) at.set(hits[0], i);
    else if (hits.length > 1 && !hits.some((c) => at.has(c))) unclear ??= { word: t, options: hits };
  });
  return { found: [...at].sort((a, b) => a[1] - b[1]).map(([c]) => c), unclear: at.size ? null : unclear };
}

/** A name the recruiter typed that nobody in the workspace has. */
function unknownName(q: string): string {
  const m = q.match(/\b(?:to|for|about|with|is|has|move|reject|shortlist|compare|and|on|of|brief|email|message|whatsapp|hold)\s+([A-Za-z]{3,}(?:\s+[A-Z][a-z]+)?)/g) ?? [];
  for (const part of m) {
    const name = part.replace(/^\S+\s+/, "");
    const all = words(name);
    if (all.every((w) => !NOT_NAMES.has(w)) && !extractSkills(name, true).length && !CITY.test(name) && (/^[A-Z]/.test(name) || /\b(?:to|email|message|whatsapp)\s+\w+[\s?.!]*$/i.test(part))) return name;
  }
  return "";
}

// ---------- Filters for lists ----------

const STAGE_WORDS: [RegExp, Stage][] = [
  [/\bapplied\b|\bapplicants?\b/i, "Applied"], [/\bassessments?\b/i, "Assessment"], [/\binterview(?:ing| rounds?| stage)\b|\bin interviews?\b/i, "Interview Rounds"],
  [/\boffer(?:ed|s)?\b/i, "Offered"], [/\baccept(?:ed|ance)?\b/i, "Accepted"], [/\bjoin(?:ed|ee|ees)\b|\bhired\b/i, "Joined"], [/\bshort[\s-]?list(?:ed)?\b|\bwait[\s-]?list(?:ed)?\b/i, "Shortlisted"],
];
const stageIn = (q: string) => STAGE_WORDS.find(([re]) => re.test(q))?.[1];
const NOISE_SKILLS = new Set(["Talent Acquisition", "Sourcing", "Growth", "Communication", "Pipeline Management", "Operations Management"]);

export function noticeDays(text: string): number | null {
  if (/immediate|serving|\b0\s*days?/i.test(text)) return 0;
  const m = text.match(/(\d+)\s*(day|week|month)/i);
  return m ? +m[1] * { day: 1, week: 7, month: 30 }[m[2].toLowerCase() as "day" | "week" | "month"] : null;
}

type Filter = { rows: Candidate[]; labels: string[]; top: number | null };
function filterCandidates(q: string, data: CopilotData, role: Role | null): Filter {
  let rows = data.candidates;
  const labels: string[] = [];
  const keep = (label: string, test: (c: Candidate) => boolean) => { rows = rows.filter(test); if (label) labels.push(label); };
  if (role) keep(`for ${role.title}`, (c) => c.role_id === role.id);
  else if (/\bcampus|fresher|college hir/i.test(q)) keep("from campus hiring", (c) => c.track === "campus");
  else if (/\blateral|experienced\b/i.test(q)) keep("from lateral hiring", (c) => c.track === "lateral");

  const named = data.candidates.map((c) => c.current_company).filter((n, i, a) => n.length > 2 && a.indexOf(n) === i && new RegExp(`\\b${n.replace(/[^\w ]/g, ".")}\\b`, "i").test(q));
  if (named.length) keep(`at ${list(named)}`, (c) => named.includes(c.current_company));
  const tier = q.match(/\b(IIT|IIM|tier[\s-]?[123])s?\b/i)?.[1].replace(/tier[\s-]?/i, "Tier ");
  if (tier) keep(`from ${tier} colleges`, (c) => c.college_tier.toLowerCase() === tier.toLowerCase());
  const college = !tier && q.match(/\b(NIT|BITS|DTU|VIT|XLRI|TISS|ISB|COEP|SRM|IIIT)\b/)?.[1];
  if (college) keep(`from ${college}`, (c) => c.college.toUpperCase().includes(college));
  const source = q.match(/\b(?:from|via|through|by)\s+(linkedin|naukri|github|referrals?|career site|agency|agencies|campus drive)\b/i)?.[1].toLowerCase().replace(/^agencies$/, "agency").replace(/^referrals$/, "referral");
  if (source) keep(`from ${source === "linkedin" ? "LinkedIn" : source === "github" ? "GitHub" : source}`, (c) => c.source.toLowerCase() === source);

  const city = q.match(CITY)?.[1];
  if (city && !(role && /\brole\b/i.test(q))) { const places = expandPlaces([city]).map((p) => p.toLowerCase()); keep(`in ${city}`, (c) => places.some((p) => c.location.toLowerCase().includes(p))); }

  const notice = /\bimmediate(?:ly)?\b/i.test(q) ? 0 : /\bnotice|\bjoin (?:in|within)|\bavailable (?:in|within)/i.test(q) ? noticeDays(q) : null;
  if (notice !== null) keep(notice ? `with notice of ${notice} days or less` : "who can join immediately", (c) => { const d = noticeDays(c.notice_period); return d !== null && d <= notice; });
  const span = q.match(/(\d{1,2})\s*(?:-|–|to)\s*(\d{1,2})\s*\+?\s*(?:years?|yrs?)/i);
  const under = q.match(/(?:under|below|less than|up to|at most|max(?:imum)?)\s*(\d{1,2})\s*(?:years?|yrs?)/i);
  const over = q.match(/(\d{1,2})\s*\+?\s*(?:years?|yrs?)/i);
  if (span) keep(`with ${span[1]}–${span[2]} years`, (c) => c.experience >= +span[1] && c.experience <= +span[2]);
  else if (under) keep(`with up to ${under[1]} years`, (c) => c.track === "lateral" && c.experience <= +under[1]);
  else if (over) keep(`with ${over[1]}+ years`, (c) => c.experience >= +over[1]);
  const floor = q.match(/\bscor\w*\s*(?:is\s*)?(?:above|over|of|at least|more than|>=?|greater than)?\s*(\d{2,3})\b|\b(?:above|over|>=?)\s*(\d{2,3})\s*(?:score|fit|%)/i);
  if (floor) keep(`scoring ${floor[1] ?? floor[2]} or more`, (c) => (c.score ?? -1) >= +(floor[1] ?? floor[2]));
  else if (/\bstrong (?:match|fit)/i.test(q)) keep("with a strong match", (c) => c.score !== null && verdict(c.score) === "Strong match");

  // Words that only name the role are not a skill filter: "product manager" is not "knows Product Management".
  const roleWords = new Set(role ? roleTokens(role.title) : []);
  const bare = ROLE_ALIASES.reduce((t, [re]) => (role ? t.replace(re, " ") : t), q).replace(STAGE_WORDS[2][0], " ").split(/\s+/).filter((w) => !roleWords.has(w.toLowerCase().replace(/\W/g, ""))).join(" ");
  const short = [...bare.matchAll(/\b(?:with|know|knows|in|using)\s+(Go|R|C)\b/g)].map((m) => m[1]);
  const skills = [...new Set([...extractSkills(bare, true), ...short])].filter((s) => !NOISE_SKILLS.has(s));
  for (const s of skills) keep(`with ${s}`, (c) => c.skills.some((x) => x.toLowerCase() === s.toLowerCase() || canonical(x) === s));

  const at = stageIn(q);
  if (/\breject/i.test(q)) keep("who are rejected", (c) => c.decision === "Rejected");
  else if (/\bon hold\b|\bheld\b/i.test(q)) keep("on hold", (c) => c.decision === "Hold");
  else if (at === "Shortlisted") keep("who are shortlisted", isShortlisted);
  else if (at && !(at === "Applied" && /\bwho (?:has |have )?applied\b|\bapplied (?:for|from|to|via|through)\b|\bapplicants?\b/i.test(q))) keep(`at ${at}`, (c) => c.in_pipeline && c.stage === at && c.decision !== "Rejected");
  else if (/\b(?:to|for) (?:review|screen)|undecided|awaiting|new candidates?|not (?:yet )?(?:reviewed|decided)/i.test(q)) keep("waiting for a decision", (c) => c.decision === "New");
  else rows = rows.filter((c) => c.decision !== "Rejected");

  const n = q.match(/\b(?:top|best|first|strongest|highest)\s+(\d{1,2})\b|\b(\d{1,2})\s+(?:best|top|strongest)\b/i);
  const top = n ? +(n[1] ?? n[2]) : /\b(?:top|best|strongest|highest)\b/i.test(q) ? 5 : null;
  if (top) rows = rows.filter((c) => c.score !== null);
  return { rows: [...rows].sort(byScore), labels, top };
}

// ---------- Dates ----------

const zoned = (d: Date, timeZone: string) => d.toLocaleDateString("en-CA", { timeZone });
const when = (iso: string, timeZone: string) => new Date(iso).toLocaleString("en-IN", { timeZone, weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
function period(q: string, now: Date, tz: string): { label: string; test: (iso: string) => boolean } | null {
  const today = new Date(`${zoned(now, tz)}T00:00:00Z`);
  const plus = (n: number) => new Date(today.getTime() + n * 86_400_000).toISOString().slice(0, 10);
  const span = (label: string, from: number, to = from) => ({ label, test: (iso: string) => { const d = zoned(new Date(iso), tz); return d >= plus(from) && d <= plus(to); } });
  const day = today.getUTCDay(), toSunday = (7 - day) % 7;
  if (/\btoday\b/i.test(q)) return span("today", 0);
  if (/day after tomorrow/i.test(q)) return span("the day after tomorrow", 2);
  if (/\btomorrow\b/i.test(q)) return span("tomorrow", 1);
  if (/\bnext week\b/i.test(q)) return span("next week", toSunday + 1, toSunday + 7);
  if (/\bthis week\b/i.test(q)) return span("this week", 0, toSunday);
  const named = DAYS.findIndex((d) => new RegExp(`\\b${d}\\b`, "i").test(q));
  return named >= 0 ? span(`on ${DAYS[named][0].toUpperCase()}${DAYS[named].slice(1)}`, (named - day + 7) % 7) : null;
}
const TIME = /\b(?:day after tomorrow|today|tomorrow|(?:next\s+)?(?:mon|tues|wednes|thurs|fri|satur|sun)day)(?:,?\s*(?:at\s*)?\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm))?/i;

// ---------- Intents ----------

const COMMAND = /^(?:(?:please|can you|could you|ok|okay|now)\s+)*(move|shift|advance|promote|shortlist|reject|hold|mark|put|change|set)\b/i;
const INTENTS: [string, RegExp][] = [
  ["jd", /\bjds?\b|\bjob (?:description|ad|post(?:ing)?)s?\b/i],
  ["search", /\bboolean\b|\bsearch strings?\b|\bx-?ray\b|\bsourcing strings?\b|\bresdex\b|\b(?:naukri|linkedin|github|google) (?:search|query|string)/i],
  ["move", COMMAND],
  ["questions", /\bquestions?\b|\bwhat (?:should|to|can|do) (?:i |we )?ask\b|\binterview kit\b/i],
  ["brief", /\bbrief(?:ing)?\b|\bprep(?:are)?\b.*\binterview|\bprep(?:are)? me\b/i],
  ["draft", /\b(?:draft|write|compose|send|prepare|create|generate)\b.*\b(?:message|e-?mail|mail|whats ?app|inmail|note|invite|invitation|nudge|follow[\s-]?up|outreach|reminder|update)\b|^(?:please\s+)?(?:e-?mail|message|whats ?app|nudge|invite|follow[\s-]?up|draft|write to|reach out)\b/i],
  ["compare", /\bcompare\b|\bcomparison\b|\bversus\b|\bvs\.?\b|\bwho is (?:better|stronger)\b|\bdifference between\b/i],
  ["scorecards", /\bscore ?cards?\b|\bevaluations?\b|\binterview(?:er)? feedback\b|\bfeedback\b|\bwhat did .*(?:say|think)\b/i],
  ["sources", /\b(?:which|what|best|top)\b.*\b(?:sources?|channels?)\b|\bsource (?:mix|performance|wise|effectiveness)|\bby source\b/i],
  ["funnel", /\bfunnel\b|\bpipeline\b|\bconversions?\b|\bdrop[\s-]?offs?\b|\bdropping\b|\b(?:losing|lose|leaking)\b|\bbottleneck|\b(?:offer )?acceptance rate\b|\bhow is hiring\b/i],
  ["agenda", /\bpending\b|\bto[\s-]?do\b|\bmy day\b|\battention\b|\bpriorit|\bwhat(?:'s| is)? (?:next|due)\b|\bwhat should i (?:do|work)\b|\bfocus on\b|\bdaily (?:summary|digest)\b|\bstand[\s-]?up\b|^(?:what(?:'s| is) )?(?:on )?(?:for )?today\??$/i],
  ["interviews", /\binterviews\b|\bwho am i (?:meeting|interviewing)\b|\b(?:next|upcoming|scheduled?) interview|\binterview (?:schedule|slot|time)|\bcalendar\b|\bschedule\b|\bwhen is\b/i],
  ["roles", /\b(?:open|all|our|which|list|active|my) (?:open )?(?:roles?|positions?|jobs?|vacanc(?:y|ies)|openings?|reqs?|requisitions?)\b|\bhow many (?:open )?(?:roles|positions|jobs|openings)\b/i],
  ["list", /\bcandidates?\b|\bpeople\b|\bprofiles?\b|\bapplicants?\b|\bfreshers?\b|\bwho (?:is|are|has|have|can|knows?|applied|joined|accepted)\b|\bwhich\b|\b(?:top|best|strongest)\b|\bhow many\b|\bshow\b.*\b(?:rejected|shortlisted|offered|joined|accepted|on hold)\b|\bshort[\s-]?list(?:ed)?\b|\bwait[\s-]?list(?:ed)?\b|\brejected\b|\bon hold\b|\boffer(?:s|ed)\b/i],
];
const FIELDS: [RegExp, string, (c: Candidate) => string][] = [
  [/\bnotice\b|\bwhen can .* join\b/i, "notice period", (c) => c.notice_period], [/\bexpect(?:ed|ing|ation)\b/i, "expected CTC", (c) => c.expected_ctc], [/\bctc\b|\bsalary\b|\bpay\b|\bcompensation\b/i, "current CTC", (c) => c.ctc],
  [/\bphone\b|\bnumber\b|\bmobile\b|\bcontact\b/i, "phone number", (c) => c.phone], [/\be-?mail (?:id|address)\b|\bwhat(?:'s| is) .* e-?mail\b/i, "email", (c) => c.email],
  [/\bwhere\b|\blocation\b|\bbased\b/i, "location", (c) => c.location], [/\bcollege\b|\bstudied?\b|\beducation\b/i, "college", (c) => c.college], [/\bexperience\b/i, "experience", (c) => (c.experience ? yrs(c.experience) : "")],
  [/\bwhat stage\b|\bstatus\b|\bwhich stage\b/i, "stage", (c) => `${c.in_pipeline ? c.stage : "not in the funnel yet"}${c.decision === "New" ? "" : ` (${c.decision})`}`],
];
const roundIn = (q: string, track: string): Round => /\bhr\b(?! business)|\bscreening\b/i.test(q) ? "HR Screening" : /\bhiring manager|\bmanagerial\b|\bmanager round\b|\bfinal round\b/i.test(q) ? "Hiring Manager" : /\bcampus\b|\bfresher/i.test(q) || track === "campus" ? "Campus / Fresher" : "Technical / Functional";
const channelIn = (q: string): Channel | null => /whats ?app|\bwa\b/i.test(q) ? "WhatsApp" : /inmail|linkedin/i.test(q) ? "LinkedIn InMail" : /\be-?mail|\bmail\b/i.test(q) ? "Email" : null;
const toneIn = (q: string): Tone | null => /\b(?:short(?:er)?|crisp(?:er)?|concise|brief(?:er)?|direct)\b/i.test(q) ? "Crisp" : /\b(?:formal|executive|professional|senior tone)\b/i.test(q) ? "Executive" : /\b(?:warm(?:er)?|friendl(?:y|ier)|casual|personal)\b/i.test(q) ? "Warm" : null;
const purposeIn = (q: string): OutreachStage | null => /\bfollow[\s-]?up|\breminder\b/i.test(q) ? "Follow-up" : /\boffer\b/i.test(q) ? "Offer Nudge" : /\binvit|\binterview\b/i.test(q) ? "Interview Invite" : /\bshort[\s-]?list/i.test(q) ? "Shortlist Update" : /\boutreach\b|\breach out\b|\bfirst message\b|\bintro/i.test(q) ? "Initial Outreach" : null;

/** "The first one", "the second candidate" or "the first two", counted in the list the last answer showed. */
function byPosition(q: string, shown: Candidate[]): Candidate[] {
  const m = q.match(/\bthe (first|1st|top|second|2nd|third|3rd|fourth|4th|fifth|5th|last) (?:(two|2|three|3)\b|(?:one|candidate|person|profile)\b)|\bthe (first|second|third|fourth|fifth|last)[.!?]*$/i);
  if (!m || shown.length < 2) return [];
  const place = (m[1] ?? m[3]).toLowerCase(), many = m[2] ? (/^(?:two|2)$/i.test(m[2]) ? 2 : 3) : 1;
  if (place === "last") return shown.slice(-many);
  const at = [/first|1st|top/, /second|2nd/, /third|3rd/, /fourth|4th/, /fifth|5th/].findIndex((re) => re.test(place));
  return shown.slice(at, at + many);
}

export function answer(data: CopilotData, input: CopilotInput): CopilotAnswer & { known: boolean } {
  const { now, timeZone: tz } = input;
  const q = input.question.trim().replace(/\s+/g, " ");
  const prior = input.context;
  const role = (id: string | null | undefined) => data.roles.find((r) => r.id === id) ?? null;
  const past = (prior?.candidateIds ?? []).map((id) => data.candidates.find((c) => c.id === id)).filter((c): c is Candidate => !!c);

  const people = findPeople(q, data.candidates);
  // A person's name can contain a word from a role title.
  const withoutNames = people.found.reduce((t, c) => t.replace(new RegExp(words(c.name).join("\\W+"), "ig"), " "), q);
  const roles = findRoles(withoutNames, data.roles);
  if (!people.found.length && !roles.length) people.found = byPosition(q, past);
  const said = /\b(?:this|that|same) (?:role|job|position)\b/i.test(q) ? role(prior?.roleId) : null;
  const theRole = roles.length === 1 ? roles[0] : said;
  const pronoun = /\b(?:him|her|he|she|his|this (?:candidate|person|profile)|both|them|they|their|these|those)\b/i.test(q);

  let intent = INTENTS.find(([, re]) => re.test(q))?.[0] ?? "";
  const rewrite = !!prior?.draft && !people.found.length && !people.unclear && q.length < 90
    && (/\b(?:shorter|short|crisp|formal|warmer|friendlier|casual|rewrite|another version|different version|try again|change the tone|more personal)\b/i.test(q) || /^(?:now |and |same |make it |as |on |for |in |via |send it )*(?:an? )?(?:whats ?app|e-?mail|inmail|linkedin)(?: inmail| message| version)?[.!?]*$/i.test(q));
  if (rewrite) intent = "draft";
  else if (/^(?:and|what about|how about|same for)\b/i.test(q) && prior?.intent && (!intent || intent === "list") && (people.found.length || theRole)) intent = prior.intent;
  // "Interview invite for X" is a message, and "best interview questions" is not a list.
  if (intent === "interviews" && /\binvit/i.test(q)) intent = "draft";
  const command = q.match(COMMAND)?.[1]?.toLowerCase() ?? "";

  const done = (r: Result, known = true): CopilotAnswer & { known: boolean } => ({
    text: r.text, blocks: r.blocks ?? [], suggestions: (r.suggestions ?? []).slice(0, 4), engine: "builtin", known,
    context: { candidateIds: past.map((c) => c.id).slice(0, 20), roleId: theRole?.id ?? prior?.roleId ?? null, intent, draft: null, ...r.context },
  });

  if (people.unclear && !roles.length) {
    const { word, options } = people.unclear;
    return done({ text: `I found ${options.length} people called "${word}". Which one do you mean?`, blocks: [{ type: "candidates", ids: options.map((c) => c.id) }], suggestions: options.slice(0, 4).map((c) => q.replace(new RegExp(`\\b${word}\\b`, "i"), c.name)) });
  }
  /** The people a command is about: named, "him" or "them", or a near spelling. */
  const who = (): Candidate[] | string => {
    if (people.found.length) return people.found;
    if (pronoun && past.length) return past;
    const near = findPeople(q, data.candidates, true);
    if (near.found.length) return near.found;
    const missing = theRole ? "" : unknownName(q);
    return missing ? `I could not find anyone called "${missing}" in this workspace. Check the spelling, or add them first.` : [];
  };
  const pickRole = (): Result | null => roles.length > 1 ? { text: `That could mean ${list(roles.map((r) => r.title), 5)}. Which role?`, suggestions: roles.slice(0, 4).map((r) => `${q.replace(/[?.!]+$/, "")} for ${r.title}`) } : null;
  const roleOf = (c: Candidate | undefined) => theRole ?? role(c?.role_id);

  switch (intent) {
    case "jd": return done(jd());
    case "search": return done(search());
    case "move": return done(move());
    case "questions": return done(questions());
    case "brief": return done(brief());
    case "draft": return done(draft());
    case "compare": return done(compare());
    case "scorecards": return done(scorecards());
    case "sources": return done(sources());
    case "funnel": return done(funnel());
    case "agenda": return done(agenda());
    case "interviews": return done(interviews());
    case "roles": if (!theRole) return done(openRoles()); break;
    case "list": if (!people.found.length) return done(candidates()); break;
  }
  if (/^(?:hi|hello|hey|namaste|good (?:morning|afternoon|evening)|thanks?|thank you|help|what can you do)\b[^a-z]*(?:there|copilot|you)?\W*$/i.test(q)) return done(help(/^than/i.test(q) ? "Happy to help. Here is what else I can do:" : "Hello. I work from the live data in this workspace. Try:"));
  let target = who();
  if (typeof target === "string") return done({ text: target });
  if (!target.length && past.length === 1 && FIELDS.some(([re]) => re.test(q))) target = past;
  if (target.length === 1) return done(profile(target[0]));
  if (target.length > 1) return done(compare());
  if (theRole) return done(roleSummary(theRole));
  if (roles.length > 1) return done(pickRole()!);
  const f = filterCandidates(q, data, null);
  if (f.labels.length) { intent = "list"; return done(candidates()); }
  return done(help(), false);

  function jd(): Result {
    if (theRole && !/\b(?:new|write|create|draft|make|generate|build)\b/i.test(q)) return { text: `Here is the job description for **${theRole.title}**.`, blocks: [{ type: "text", title: theRole.title, text: jdText(theRole) }, { type: "link", href: `/roles?role=${theRole.id}`, label: "Edit in Roles" }], context: { roleId: theRole.id } };
    const rest = q.replace(/^.*?\b(?:jds?|job (?:description|ad|post(?:ing)?)s?)\b\s*(?:for|of|:|-)?\s*(?:an?\s|the\s)?/i, "").trim();
    const title = rest.split(/\s+(?:in|at|with|who|having|needing|based|for|requiring|role|position|and)\s+|[,;:.(]|\s+role\b|\s+\d/i)[0].trim();
    if (!title || title.length > 80) return { text: "Which role is the job description for? Add the title and anything the hiring manager told you.", suggestions: ["Write a JD for a Senior Java Developer in Pune, 5-8 years, Kafka and AWS"] };
    const { assumptions, ...made } = buildJd({ title: title[0].toUpperCase() + title.slice(1), level: /\bsenior|\bsr\b/i.test(title) ? "Senior" : /\blead\b/i.test(title) ? "Lead" : /\bjunior|\bjr\b/i.test(title) ? "Junior" : "", team: "", location: "", ctc: "", track: /\bcampus|\bfresher|\btrainee|\bintern\b/i.test(q) ? "campus" : "lateral", notes: rest.slice(title.length) });
    return { text: `Here is a first draft for **${made.title}**.${assumptions.length ? `\n\nPlease check these with the hiring manager:\n${assumptions.map((a) => `- ${a}`).join("\n")}` : ""}`, blocks: [{ type: "text", title: made.title, text: jdText(made) }, { type: "jd", role: made }] };
  }

  function search(): Result {
    if (!theRole && roles.length > 1) return pickRole()!;
    const free = q.replace(/^.*?\b(?:for|to find)\s+(?:an?\s|the\s)?/i, "");
    const title = theRole?.title ?? (free !== q ? free.split(/\s+(?:in|with|who|having|at|based|from)\s+|[,;.?]|\s+\d/i)[0].trim() : "");
    const skills = [...new Set([...(theRole?.must_have ?? []), ...extractSkills(theRole ? withoutNames : free.slice(title.length), true).filter((s) => !NOISE_SKILLS.has(s))])];
    if (!title || title.length > 80) return { text: "Which role should I search for?", suggestions: data.roles.slice(0, 4).map((r) => `Boolean search for ${r.title}`) };
    const city = q.match(CITY)?.[1] ?? theRole?.location ?? "";
    const range = q.match(/(\d{1,2})\s*(?:-|–|to)\s*(\d{1,2})/);
    const res = buildSearches({ title, skills: skills.length ? skills : (role(theRole?.id)?.must_have ?? []), min_exp: range ? +range[1] : theRole?.min_exp ?? 0, max_exp: range ? +range[2] : theRole?.max_exp ?? 0, locations: city ? [city] : [], companies: [], colleges: [], exclude: [] });
    const only = /\bnaukri|resdex\b/i.test(q) ? "Naukri" : /\bx-?ray|google\b/i.test(q) ? "Google X-Ray" : /\bgithub\b/i.test(q) ? "GitHub" : /\blinkedin\b/i.test(q) ? "LinkedIn" : "";
    const strings = res.strings.filter((s) => !only || s.platform === only);
    return { text: `Search strings for **${title}**${city ? ` in ${city}` : ""}. Copy one, or open it on the site.`, blocks: [{ type: "searches", strings: strings.length ? strings : res.strings }, { type: "link", href: theRole ? `/sourcing?role=${theRole.id}` : "/sourcing", label: "Refine in Sourcing copilot" }], suggestions: theRole ? [`Top candidates for ${theRole.title}`] : [] };
  }

  function move(): Result {
    const target = q.match(/\b(?:to|as|into|in|on|at)\s+(?:the\s+)?(.+)$/i)?.[1] ?? "";
    const next = /\bnext (?:stage|round|step)\b/i.test(q) || (["advance", "promote"].includes(command) && !stageIn(target));
    const decision = command === "reject" || /\breject(?:ed)?\b/i.test(target) ? "Rejected" as const : command === "hold" || /\bhold\b/i.test(target) ? "Hold" as const : null;
    const stage = decision || next ? null : command === "shortlist" ? "Shortlisted" as const : stageIn(target) ?? (/\binterview/i.test(target) ? "Interview Rounds" as const : null);
    let chosen = who();
    if (typeof chosen === "string") return { text: chosen };
    if (!chosen.length) {
      const f = filterCandidates(q.replace(COMMAND, " ").replace(/\b(?:to|as|into|on)\s+(?:the\s+)?(?:hold|reject\w*|short\w*|next \w+|assessment|interview[\w ]*|offer\w*|accept\w*|join\w*|applied).*$/i, ""), data, theRole);
      // A bulk change needs a real filter, never "everyone".
      if (f.labels.length || f.top) chosen = f.rows.slice(0, f.top ?? 25);
      if (!chosen.length) return { text: "Who should I update? Name the candidate, for example **Move Meera Pillai to Interview Rounds**, or a group such as **Shortlist the top 3 for Data Scientist**." };
    }
    if (!stage && !decision && !next) return { text: `Which stage should I move ${list(chosen.map((c) => c.name))} to? The stages are ${STAGES.join(", ")}.`, suggestions: STAGES.slice(2, 6).map((s) => `Move ${chosen[0].name} to ${s}`), context: { candidateIds: chosen.map((c) => c.id) } };
    const changes = chosen.map((c) => {
      const patch: CandidatePatch = {};
      if (decision) { if (c.decision !== decision) patch.decision = decision; }
      else {
        const to = next ? STAGES[Math.min(STAGES.length - 1, depth(c) + 1)] : stage!;
        // Shortlisting someone already further along must not pull them back.
        if (!(command === "shortlist" && c.in_pipeline && depth(c) > depth({ ...c, stage: to })) && c.stage !== to) patch.stage = to;
        if (!c.in_pipeline) Object.assign(patch, { in_pipeline: true, stage: to });
        if ((c.decision === "Rejected" || (c.decision !== "Shortlisted" && STAGES.indexOf(to) >= 2))) patch.decision = "Shortlisted";
      }
      return { c, patch };
    }).filter((x) => Object.keys(x.patch).length);
    const ids = chosen.map((c) => c.id);
    if (!changes.length) return { text: `${list(chosen.map((c) => c.name))} ${chosen.length === 1 ? "is" : "are"} already there, so nothing needs to change.`, context: { candidateIds: ids } };
    const goal = (x: (typeof changes)[number]) => decision ?? x.patch.stage ?? "Shortlisted";
    const lines = changes.map((x) => `- **${x.c.name}**: ${decision ? x.c.decision : x.c.in_pipeline ? x.c.stage : "not in the funnel"} → ${goal(x)}`);
    return { text: `Please confirm before I save ${changes.length === 1 ? "this change" : `these ${changes.length} changes`}:\n${lines.join("\n")}`, blocks: [{ type: "change", label: changes.length === 1 ? `${decision === "Rejected" ? "Reject" : decision === "Hold" ? "Put on hold" : `Move to ${goal(changes[0])}`}` : `Update ${changes.length} candidates`, changes: changes.map((x) => ({ id: x.c.id, patch: x.patch })) }], suggestions: chosen.length === 1 && !decision ? [`Draft an email to ${chosen[0].name}`] : [], context: { candidateIds: ids } };
  }

  function questions(): Result {
    const target = who();
    if (typeof target === "string") return { text: target };
    const c = target[0], r = roleOf(c);
    if (!r) return pickRole() ?? { text: "Which role or candidate are the questions for?", suggestions: data.roles.slice(0, 3).map((x) => `Interview questions for ${x.title}`) };
    const round = roundIn(withoutNames, r.track);
    const kit = buildKit(r, round, c ?? null);
    return { text: `**${round}** questions for ${c ? `${c.name}, ` : ""}${r.title}. Open a question to see what a good answer includes.`, blocks: [{ type: "questions", items: kit.questions.map(({ question, good }) => ({ question, good })) }, { type: "link", href: c ? `/scorecards?candidate=${c.id}` : "/scorecards", label: "Score an interview" }], suggestions: c ? [`Brief me on ${c.name}`] : [`Top candidates for ${r.title}`], context: { candidateIds: c ? [c.id] : [], roleId: r.id } };
  }

  function brief(): Result {
    let target = who();
    if (typeof target === "string") return { text: target };
    if (!target.length) { const n = upcoming()[0]; const c = data.candidates.find((x) => x.id === n?.candidate_id); if (c && /\bnext\b|\binterview\b/i.test(q)) target = [c]; }
    const c = target[0];
    if (!c) return { text: "Who should I brief you on?", suggestions: upcoming().slice(0, 3).map((i) => `Brief me on ${nameOf(i)}`) };
    const r = roleOf(c);
    if (!r) return { text: `${c.name} has no role yet. Choose one in their profile, then ask again.`, blocks: [{ type: "candidates", ids: [c.id] }] };
    const slot = upcoming().find((i) => i.candidate_id === c.id);
    const b = buildBrief(r, c, roundIn(slot?.round ?? withoutNames, r.track));
    const text = [b.headline, "", ...b.facts.map((f) => `${f.label}: ${f.value}`), "", "FOCUS AREAS", ...b.focus.map((x) => `• ${x}`), ...(b.flags.length ? ["", "TO CHECK", ...b.flags.map((x) => `• ${x}`)] : []), "", "QUESTIONS", ...b.questions.map((x, i) => `${i + 1}. ${x}`)].join("\n");
    return { text: `Brief on **${c.name}** for ${r.title}.${slot ? ` The interview is on ${when(slot.starts_at, tz)}${slot.interviewer ? ` with ${slot.interviewer}` : ""}.` : ""}`, blocks: [{ type: "text", title: `Brief: ${c.name}`, text }, { type: "link", href: `/interviews?candidate=${c.id}`, label: "Open in Interview prep" }], suggestions: [`Interview questions for ${c.name}`, `Draft an interview invite for ${c.name}`], context: { candidateIds: [c.id], roleId: r.id } };
  }

  function draft(): Result {
    const target = rewrite ? data.candidates.filter((c) => c.id === prior!.draft!.candidateId) : who();
    if (typeof target === "string") return { text: target };
    if (!target.length) {
      const pool = (theRole ? data.candidates.filter((c) => c.role_id === theRole.id) : data.candidates).filter((c) => isShortlisted(c) && depth(c) < 5).sort(byScore).slice(0, 4);
      return { text: "Who is the message for?", suggestions: pool.map((c) => `Draft ${/whats/i.test(q) ? "a WhatsApp message" : "an email"} to ${c.name}`) };
    }
    const blocks: CopilotBlock[] = [];
    const specs: DraftSpec[] = [];
    for (const c of target.slice(0, 3)) {
      const old = rewrite ? prior!.draft! : null;
      const slot = upcoming().find((i) => i.candidate_id === c.id);
      const natural: OutreachStage = c.stage === "Offered" ? "Offer Nudge" : slot ? "Interview Invite" : c.in_pipeline && isShortlisted(c) ? "Shortlist Update" : "Initial Outreach";
      const stage = (rewrite ? null : purposeIn(withoutNames)) ?? old?.stage ?? natural;
      const said = q.match(TIME)?.[0] ?? "";
      const spec: DraftSpec = { candidateId: c.id, channel: channelIn(withoutNames) ?? old?.channel ?? "Email", stage, tone: toneIn(withoutNames) ?? old?.tone ?? "Warm", variant: old ? old.variant + 1 : 0, when: said || old?.when || ((stage === "Interview Invite" || stage === "Shortlist Update") && slot ? when(slot.starts_at, tz) : "") };
      const r = roleOf(c) ?? { title: "open", location: "", team: "", ctc: "", track: c.track, must_have: [], responsibilities: [], overview: "" };
      const msg = writeOutreach({ name: c.name, company: c.current_company, title: c.current_title, experience: c.experience, college: c.college, skills: c.analysis?.matched.map((m) => m.skill) ?? c.skills, highlight: c.analysis?.highlights[0] ?? "", role: r, channel: spec.channel, stage, tone: spec.tone, when: spec.when, meetingLink: slot && spec.when === when(slot.starts_at, tz) ? slot.meeting_link : "", hiringCompany: data.settings.company, recruiter: data.settings.recruiter, note: "", variant: spec.variant });
      specs.push(spec);
      blocks.push({ type: "draft", spec, ...msg });
    }
    const s = specs[0], names = list(target.slice(0, 3).map((c) => c.name));
    return { text: `${s.stage} by ${s.channel === "LinkedIn InMail" ? "LinkedIn" : s.channel} for **${names}**. Nothing has been sent. Edit it, then open it in your mail or chat app.${target.length > 3 ? " I wrote the first three." : ""}`, blocks, suggestions: [s.tone === "Crisp" ? "Make it warmer" : "Make it shorter", s.channel === "WhatsApp" ? "As an email" : "On WhatsApp", "Try another version"], context: { candidateIds: target.map((c) => c.id), draft: specs.length === 1 ? s : null, intent: "draft" } };
  }

  function compare(): Result {
    let target = who();
    if (typeof target === "string") return { text: target };
    if (target.length < 2) { const f = filterCandidates(q, data, theRole ?? (target[0] ? role(target[0].role_id) : null)); target = [...target, ...f.rows.filter((c) => c.score !== null && !(target as Candidate[]).includes(c))].slice(0, target.length ? 2 : f.top ?? 3); }
    if (target.length < 2 || (!people.found.length && !theRole && !pronoun)) return { text: "Name two or more people to compare, or ask me to compare the top 3 for a role." };
    const c = target.slice(0, 4);
    const row = (label: string, get: (x: Candidate) => string | number) => [label, ...c.map((x) => get(x) || "–")];
    const best = [...c].sort(byScore)[0], second = [...c].sort(byScore)[1];
    const same = new Set(c.map((x) => x.role_id)).size === 1;
    const lead = best.score === null ? "They have not been scored yet." : same ? (best.score === second.score ? `**${best.name}** and **${second.name}** have the same fit score of ${best.score}.` : `**${best.name}** has the higher fit score, ${best.score}${second.score === null ? "" : ` against ${second.score} for ${second.name}`}.${second.analysis?.missing.length ? ` ${second.name}'s resume does not show ${list(second.analysis.missing)}.` : ""}`) : "They are scored for different roles, so the scores are not directly comparable.";
    return { text: lead, blocks: [{ type: "table", columns: ["", ...c.map((x) => x.name)], rows: [row("Fit score", (x) => x.score ?? ""), row("Role", (x) => role(x.role_id)?.title ?? ""), row("Stage", (x) => (x.in_pipeline ? x.stage : "Not in funnel")), row("Experience", (x) => (x.experience ? yrs(x.experience) : "")), row("Now at", (x) => x.current_company || x.college), row("Notice", (x) => x.notice_period), row("Expected CTC", (x) => x.expected_ctc), row("Matched skills", (x) => x.analysis?.matched.map((m) => m.skill).join(", ") ?? ""), row("Missing skills", (x) => x.analysis?.missing.join(", ") ?? ""), row("To check", (x) => x.analysis?.flags[0] ?? "")] }], suggestions: [`Interview questions for ${best.name}`, `Draft an email to ${best.name}`], context: { candidateIds: c.map((x) => x.id) } };
  }

  function scorecards(): Result {
    const target = who();
    if (typeof target === "string") return { text: target };
    const ids = new Set(target.map((c) => c.id));
    const cards = data.scorecards.filter((s) => (!ids.size || ids.has(s.candidate_id ?? "")) && (!theRole || s.role_id === theRole.id));
    if (!cards.length) return { text: `No scorecards ${target.length ? `for ${list(target.map((c) => c.name))} ` : theRole ? `for ${theRole.title} ` : ""}yet.`, blocks: [{ type: "link", href: target[0] ? `/scorecards?candidate=${target[0].id}` : "/scorecards", label: "Score an interview" }], context: { candidateIds: [...ids] } };
    if (target.length === 1) return { text: cards.map((s) => { const r = Object.entries(s.ratings).filter(([, v]) => v.score).sort((a, b) => b[1].score - a[1].score); return `**${s.round}: ${s.recommendation}, ${s.overall} out of 5**${s.interviewer ? `, by ${s.interviewer}` : ""}\n- Strongest: ${r[0]?.[0] ?? "–"} (${r[0]?.[1].score ?? "–"})\n- Weakest: ${r.at(-1)?.[0] ?? "–"} (${r.at(-1)?.[1].score ?? "–"})${s.notes ? `\n- Notes: ${s.notes}` : ""}`; }).join("\n\n"), blocks: [{ type: "link", href: "/scorecards", label: "Open scorecards" }], context: { candidateIds: [...ids] } };
    const hire = cards.filter((s) => s.recommendation !== "No Hire").length;
    return { text: `${plural(cards.length, "scorecard")}${theRole ? ` for ${theRole.title}` : ""}, averaging ${(cards.reduce((n, s) => n + s.overall, 0) / cards.length).toFixed(1)} out of 5. ${hire} of ${cards.length} recommend hiring.`, blocks: [{ type: "table", columns: ["Candidate", "Round", "Score", "Result", "Interviewer"], rows: [...cards].sort((a, b) => b.overall - a.overall).slice(0, 15).map((s) => [s.candidate_name, s.round, s.overall, s.recommendation, s.interviewer || "–"]) }, { type: "link", href: "/scorecards", label: "Open scorecards" }], context: { candidateIds: cards.map((s) => s.candidate_id ?? "").filter(Boolean).slice(0, 20) } };
  }

  function scope(): { rows: Candidate[]; label: string } {
    const track = /\bcampus|fresher/i.test(q) ? "campus" : /\blateral\b/i.test(q) ? "lateral" : "";
    return { rows: data.candidates.filter((c) => c.in_pipeline && (!theRole || c.role_id === theRole.id) && (!track || c.track === track)), label: theRole ? ` for ${theRole.title}` : track ? ` for ${track} hiring` : "" };
  }
  function sources(): Result {
    const { rows, label } = scope();
    const groups = [...new Set(rows.map((c) => c.source || "Not set"))].map((name) => { const g = rows.filter((c) => (c.source || "Not set") === name); return { name, n: g.length, offers: g.filter((c) => depth(c) >= 4).length }; }).sort((a, b) => b.offers - a.offers || b.n - a.n);
    if (!groups.length) return { text: `There are no candidates in the funnel${label} yet.` };
    return { text: `**${groups[0].name}** has brought the most offers${label}: ${groups[0].offers} from ${plural(groups[0].n, "candidate")}.`, blocks: [{ type: "table", columns: ["Source", "Candidates", "Reached offer", "Offer rate"], rows: groups.map((g) => [g.name, g.n, g.offers, pct(g.offers, g.n)]) }, { type: "link", href: "/funnel", label: "Open funnel" }] };
  }
  function funnel(): Result {
    if (!theRole && roles.length > 1) return pickRole()!;
    const { rows, label } = scope();
    if (!rows.length) return { text: `There are no candidates in the funnel${label} yet.` };
    const reach = STAGES.map((_, i) => rows.filter((c) => depth(c) >= i).length);
    // People who accepted but have not joined yet are waiting, not lost, so that step is left out.
    const drop = STAGES.slice(0, 6).map((s, i) => ({ s, i, rate: i && reach[i - 1] >= 3 ? reach[i] / reach[i - 1] : 1 })).sort((a, b) => a.rate - b.rate)[0];
    const active = rows.filter((c) => c.decision !== "Rejected" && c.stage !== "Joined").length;
    return { text: `${plural(rows.length, "candidate")} in the funnel${label}, ${active} still active. ${reach[4]} reached an offer, ${reach[5]} accepted and ${reach[6]} joined.${drop.rate < 1 ? `\n\nThe weakest step is **${STAGES[drop.i - 1]}** to **${drop.s}**: ${pct(reach[drop.i], reach[drop.i - 1])} have moved on so far.${reach[5] > reach[6] ? ` This leaves out joining, because ${reach[5] - reach[6]} who accepted may still be serving notice.` : ""}` : ""}`, blocks: [{ type: "table", columns: ["Stage", "Reached", "From previous", "Now here"], rows: STAGES.map((s, i) => [s, reach[i], i ? pct(reach[i], reach[i - 1]) : "–", rows.filter((c) => c.stage === s && c.decision !== "Rejected").length]) }, { type: "link", href: "/funnel", label: "Open funnel" }], suggestions: ["Which source works best?", ...(theRole ? [`Top candidates for ${theRole.title}`] : ["What is pending today?"])] };
  }

  function upcoming(): Interview[] { return data.interviews.filter((i) => isUpcoming(i) && new Date(i.starts_at).getTime() > now.getTime() - 2 * 3_600_000).sort((a, b) => a.starts_at.localeCompare(b.starts_at)); }
  function nameOf(i: Interview): string { return data.candidates.find((c) => c.id === i.candidate_id)?.name ?? "Candidate"; }
  function interviews(): Result {
    const target = who();
    if (typeof target === "string") return { text: target };
    const ids = new Set(target.map((c) => c.id)), p = period(q, now, tz);
    const past = /\b(?:past|completed|last week|yesterday|no[\s-]?shows?|cancelled)\b/i.test(q);
    let rows = past ? data.interviews.filter((i) => !upcoming().includes(i)).sort((a, b) => b.starts_at.localeCompare(a.starts_at)) : p ? data.interviews.filter((i) => isUpcoming(i) && p.test(i.starts_at)).sort((a, b) => a.starts_at.localeCompare(b.starts_at)) : upcoming();
    rows = rows.filter((i) => (!ids.size || ids.has(i.candidate_id ?? "")) && (!theRole || i.role_id === theRole.id));
    const scopeText = `${ids.size ? ` with ${list(target.map((c) => c.name))}` : ""}${theRole ? ` for ${theRole.title}` : ""}${p && !past ? ` ${p.label}` : ""}`;
    const link: CopilotBlock = { type: "link", href: ids.size === 1 ? `/interviews?candidate=${[...ids][0]}` : "/interviews", label: rows.length ? "Open the schedule" : "Plan an interview" };
    if (!rows.length) { const n = upcoming()[0]; return { text: `No ${past ? "past " : ""}interviews${scopeText}${p || past ? "" : " are scheduled"}.${n && !ids.size && !past ? ` The next one is ${nameOf(n)} on ${when(n.starts_at, tz)}.` : ""}`, blocks: [link], context: { candidateIds: [...ids] } }; }
    if (/\bnext interview\b/i.test(q)) rows = rows.slice(0, 1);
    return { text: `${plural(rows.length, past ? "past interview" : "interview")}${scopeText}${p || past ? "" : " coming up"}.`, blocks: [{ type: "interviews", ids: rows.slice(0, 15).map((i) => i.id) }, link], suggestions: [`Brief me on ${nameOf(rows[0])}`, `Draft an interview invite for ${nameOf(rows[0])}`], context: { candidateIds: rows.map((i) => i.candidate_id ?? "").filter(Boolean).slice(0, 20) } };
  }

  function agenda(): Result {
    const today = zoned(now, tz);
    const meet = data.interviews.filter((i) => isUpcoming(i) && zoned(new Date(i.starts_at), tz) === today);
    const review = data.candidates.filter((c) => c.decision === "New" && c.score !== null).sort(byScore);
    const offers = data.candidates.filter((c) => c.in_pipeline && c.stage === "Offered" && c.decision !== "Rejected");
    const waiting = data.candidates.filter((c) => c.in_pipeline && c.stage === "Shortlisted" && c.decision !== "Rejected" && !upcoming().some((i) => i.candidate_id === c.id));
    const unscored = data.interviews.filter((i) => i.status === "Completed" && !data.scorecards.some((s) => s.candidate_id === i.candidate_id && s.round === i.round));
    const leads = data.candidates.filter((c) => !c.in_pipeline && c.origin === "sourced");
    const next = upcoming()[0], names = (l: Candidate[]) => (l.length > 3 ? `${l.slice(0, 3).map((c) => c.name).join(", ")} and ${l.length - 3} more` : list(l.map((c) => c.name)));
    const lines = [
      meet.length ? `**${plural(meet.length, "interview")} today**: ${meet.map((i) => `${nameOf(i)} at ${new Date(i.starts_at).toLocaleTimeString("en-IN", { timeZone: tz, hour: "numeric", minute: "2-digit" })}`).join(", ")}` : `**No interviews today**${next ? `. Next: ${nameOf(next)}, ${when(next.starts_at, tz)}` : ""}`,
      offers.length && `**${plural(offers.length, "offer")} waiting for an answer**: ${names(offers)}`, waiting.length && `**${waiting.length} shortlisted without an interview**: ${names(waiting)}`,
      review.length && `**${plural(review.length, "candidate")} to review**: ${names(review)}`, unscored.length && `**${plural(unscored.length, "interview")} without a scorecard**: ${list([...new Set(unscored.map(nameOf))])}`, leads.length && `**${plural(leads.length, "sourced profile")} to contact**: ${names(leads)}`,
    ].filter(Boolean);
    return { text: `Here is what needs you:\n${lines.map((l) => `- ${l}`).join("\n")}`, blocks: meet.length ? [{ type: "interviews", ids: meet.map((i) => i.id) }] : [], suggestions: [offers[0] && `Draft an offer nudge to ${offers[0].name}`, next && `Brief me on ${nameOf(next)}`, review.length > 0 && "Show candidates to review"].filter((s): s is string => !!s) };
  }

  function openRoles(): Result {
    const rows = data.roles.filter((r) => /\ball\b/i.test(q) || r.status === "Open");
    if (!rows.length) return { text: "There are no open roles yet.", blocks: [{ type: "link", href: "/roles", label: "Build a job description" }] };
    return { text: `${plural(rows.length, /\ball\b/i.test(q) ? "role" : "open role")}.`, blocks: [{ type: "table", columns: ["Role", "Location", "Experience", "Active", "At offer or beyond"], rows: rows.map((r) => { const c = data.candidates.filter((x) => x.role_id === r.id && x.in_pipeline && x.decision !== "Rejected"); return [r.title, r.location || "–", r.track === "campus" ? "Freshers" : `${r.min_exp}–${r.max_exp} years`, c.length, c.filter((x) => depth(x) >= 4).length]; }) }, { type: "link", href: "/roles", label: "Open roles" }], suggestions: rows.slice(0, 3).map((r) => `Top candidates for ${r.title}`) };
  }

  function candidates(): Result {
    if (!theRole && roles.length > 1) return pickRole()!;
    const missing = /\b(?:named|called)\s+(\w+)/i.exec(q)?.[1];
    if (missing) return { text: `I could not find anyone called "${missing}" in this workspace.` };
    const f = filterCandidates(q, data, theRole);
    const label = f.labels.join(" ");
    if (!f.rows.length) return { text: `No candidates found${label ? ` ${label}` : ""}.`, suggestions: theRole ? [`Boolean search for ${theRole.title}`, `Top candidates for ${theRole.title}`] : ["Show shortlisted candidates", "Show open roles"], context: { candidateIds: [] } };
    const show = f.rows.slice(0, f.top ?? 10);
    const at = stageIn(q), passed = at && /\bhow many\b/i.test(q) ? scope().rows.filter((c) => depth(c) >= STAGES.indexOf(at)).length : 0;
    const text = f.top ? `Top ${show.length === 1 ? "candidate" : show.length} ${label}, by fit score.` : `${plural(f.rows.length, "candidate")}${label ? ` ${label}` : ""}.${passed > f.rows.length ? ` ${passed} have reached that stage or gone further.` : ""}${f.rows.length > show.length ? ` Showing the ${show.length} with the best scores.` : ""}`;
    const first = show[0], second = show[1];
    return { text, blocks: [{ type: "candidates", ids: show.map((c) => c.id) }], suggestions: [second && `Compare ${first.name} and ${second.name}`, `Draft an email to ${first.name}`, `Interview questions for ${first.name}`].filter((s): s is string => !!s), context: { candidateIds: show.map((c) => c.id) } };
  }

  function profile(c: Candidate): Result {
    const field = FIELDS.find(([re]) => re.test(withoutNames));
    const context = { candidateIds: [c.id], roleId: c.role_id };
    if (field) { const v = field[2](c); return { text: v ? `${c.name}'s ${field[1]}: **${v}**.` : `No ${field[1]} is recorded for ${c.name}.`, blocks: [{ type: "candidates", ids: [c.id] }], context }; }
    const r = role(c.role_id), a = c.analysis, slot = upcoming().find((i) => i.candidate_id === c.id), card = data.scorecards.find((s) => s.candidate_id === c.id);
    const lines = [
      `**${c.name}**${c.current_title || c.college ? `, ${[c.current_title, c.current_company].filter(Boolean).join(" at ") || c.college}` : ""}.${r ? ` ${c.in_pipeline ? `At **${c.stage}** for ${r.title}` : `Being considered for ${r.title}`}${c.decision === "Rejected" ? ", rejected" : c.decision === "Hold" ? ", on hold" : ""}.` : ""}`, "",
      a?.strengths[0] && `- Strengths: ${a.strengths.slice(0, 2).join("; ")}`, a?.gaps[0] && `- Gaps: ${a.gaps.slice(0, 2).join("; ")}`, a?.flags[0] && `- To check: ${a.flags[0]}`,
      (c.notice_period || c.expected_ctc) && `- ${[c.notice_period && `Notice: ${c.notice_period}`, c.expected_ctc && `Expects: ${c.expected_ctc}`].filter(Boolean).join(". ")}`,
      card && `- ${card.round} scorecard: ${card.recommendation}, ${card.overall} out of 5`, slot && `- Next interview: ${slot.round}, ${when(slot.starts_at, tz)}`,
    ].filter((l): l is string => typeof l === "string");
    return { text: lines.join("\n").trim(), blocks: [{ type: "candidates", ids: [c.id] }], suggestions: [`Interview questions for ${c.name}`, `Draft an email to ${c.name}`, ...(depth(c) < 6 && c.in_pipeline ? [`Move ${c.name} to ${STAGES[depth(c) + 1]}`] : [])], context };
  }

  function roleSummary(r: Role): Result {
    const rows = data.candidates.filter((c) => c.role_id === r.id && c.decision !== "Rejected").sort(byScore);
    return { text: `**${r.title}**${r.location ? `, ${r.location}` : ""}. ${r.track === "campus" ? "Freshers" : `${r.min_exp}–${r.max_exp} years`}${r.ctc ? `, ${r.ctc}` : ""}. ${r.status}.\n- Must have: ${r.must_have.join(", ") || "none listed"}\n- ${plural(rows.filter((c) => c.in_pipeline).length, "active candidate")}, ${rows.filter((c) => depth(c) >= 4).length} at offer or beyond`, blocks: rows.length ? [{ type: "candidates", ids: rows.slice(0, 3).map((c) => c.id) }] : [], suggestions: [`Top candidates for ${r.title}`, `Boolean search for ${r.title}`, `Interview questions for ${r.title}`, `Funnel for ${r.title}`], context: { roleId: r.id, candidateIds: rows.slice(0, 3).map((c) => c.id) } };
  }

  function help(intro = "I did not understand that one. I can answer from this workspace:"): Result {
    return { text: intro + "\n- **Candidates**: \"Shortlisted for Data Scientist\", \"Java people in Pune with 30 days notice\"\n- **Funnel**: \"Where are we losing people?\", \"Which source works best?\"\n- **Messages**: \"Draft a WhatsApp follow-up to Sneha\"\n- **Interviews**: \"What is on tomorrow?\", \"HR questions for Ritika\"\n- **Updates**: \"Move Meera to Interview Rounds\"\n- **Sourcing**: \"Boolean search for a DevOps engineer in Pune\"", suggestions: ["What is pending today?", "Show shortlisted candidates", "How is the funnel doing?"], context: prior ?? {} };
  }
}

/** A short, fact-only view of the workspace for a live model. Leaves out email, phone and pay. */
export function snapshot(data: CopilotData, focus: string[], now: Date, timeZone: string) {
  const title = (id: string | null) => data.roles.find((r) => r.id === id)?.title ?? "";
  const rows = [...data.candidates].sort((a, b) => Number(focus.includes(b.id)) - Number(focus.includes(a.id)) || byScore(a, b));
  return {
    today: now.toLocaleString("en-IN", { timeZone, dateStyle: "full", timeStyle: "short" }),
    roles: data.roles.slice(0, 40).map((r) => ({ title: r.title, status: r.status, location: r.location, years: `${r.min_exp}-${r.max_exp}`, must_have: r.must_have })),
    funnel_now: Object.fromEntries(STAGES.map((s) => [s, data.candidates.filter((c) => c.in_pipeline && c.stage === s && c.decision !== "Rejected").length])),
    interviews: data.interviews.slice(-40).map((i) => ({ candidate: data.candidates.find((c) => c.id === i.candidate_id)?.name, round: i.round, at: when(i.starts_at, timeZone), status: i.status, interviewer: i.interviewer })),
    scorecards: data.scorecards.slice(0, 30).map((s) => ({ candidate: s.candidate_name, round: s.round, overall: s.overall, result: s.recommendation, notes: s.notes.slice(0, 200) })),
    candidates: rows.slice(0, 80).map((c) => ({ name: c.name, role: title(c.role_id), stage: c.in_pipeline ? c.stage : "not in funnel", decision: c.decision, score: c.score, years: c.experience, now: c.current_company || c.college, city: c.location, notice: c.notice_period, matched: c.analysis?.matched.map((m) => m.skill).slice(0, 6) ?? c.skills.slice(0, 6), missing: c.analysis?.missing.slice(0, 4) })),
    candidates_total: data.candidates.length,
  };
}
