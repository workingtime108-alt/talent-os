import type { RoleDraft, Track } from "../types";
import { CITY, degreesIn } from "./parse";
import { extractSkills, keywords } from "./skills";

export type JdInput = { title: string; level: string; team: string; location: string; ctc: string; track: Track; notes: string };
export type JdResult = RoleDraft & { assumptions: string[] };

type Family = { match: RegExp; does: string; duties: string[]; must: string[]; good: string[]; education: string };
const FAMILIES: Family[] = [
  { match: /graduate engineer|\bget\b|engineer trainee/i, does: "learn on live engineering projects and grow into an independent engineer", education: "BTech/BE (final year or recent graduate)", must: ["Problem Solving", "Communication", "Teamwork"], good: ["AutoCAD", "MATLAB", "Python"],
    duties: ["Complete structured rotations across engineering functions", "Work on live projects with a senior engineer as mentor", "Collect and analyse test or production data and report findings", "Document processes, designs and learnings clearly", "Present project outcomes to department leaders"] },
  { match: /management trainee|\bmt\b|leadership program/i, does: "rotate across business functions and own a measurable project in each", education: "MBA/PGDM (final year or recent graduate)", must: ["Problem Solving", "Communication", "Data Analysis", "Presentation Skills"], good: ["Excel", "Power BI", "Market Research"],
    duties: ["Rotate through sales, operations, finance and strategy", "Own a business project in each rotation, from problem to result", "Analyse market and performance data to recommend actions", "Work with cross-functional teams to implement changes", "Present findings to senior leadership"] },
  { match: /data scien|machine learning|\bml\b|\bai\b/i, does: "build models that improve real product and business decisions", education: "BTech/BE, MTech or MSc in a quantitative field", must: ["Python", "Machine Learning", "SQL", "Statistics"], good: ["Deep Learning", "MLOps", "Spark"],
    duties: ["Turn business questions into modelling problems with clear success metrics", "Build, validate and deploy machine learning models", "Design experiments and interpret results", "Work with engineers to run models reliably in production", "Explain findings and trade-offs to non-technical stakeholders"] },
  { match: /data engineer/i, does: "build the pipelines and warehouse the business relies on for decisions", education: "BTech/BE or equivalent", must: ["SQL", "Python", "ETL", "Data Warehousing"], good: ["Spark", "Airflow", "Kafka"],
    duties: ["Design and maintain batch and streaming data pipelines", "Model data for analytics and reporting", "Monitor data quality and fix issues at the source", "Tune cost and performance of the data platform"] },
  { match: /devops|\bsre\b|platform|reliability|cloud/i, does: "keep production reliable and make shipping software fast and safe", education: "BTech/BE or equivalent", must: ["AWS", "Kubernetes", "Terraform", "CI/CD"], good: ["Observability", "Python", "Linux"],
    duties: ["Run and improve cloud infrastructure as code", "Build and maintain CI/CD pipelines", "Set reliability targets and lead incident response", "Improve monitoring, alerting and cost visibility"] },
  { match: /front.?end|react|\bui\b/i, does: "build fast, accessible interfaces that customers use every day", education: "BTech/BE or equivalent", must: ["JavaScript", "TypeScript", "React", "CSS"], good: ["Next.js", "Unit Testing", "GraphQL"],
    duties: ["Build and maintain responsive user interfaces", "Work with designers to turn designs into reusable components", "Improve page speed and accessibility", "Write tests and review code", "Work with backend engineers on API contracts"] },
  { match: /product manager|product owner|\bpm\b/i, does: "own a product area from customer problem to measurable outcome", education: "BTech/BE or MBA", must: ["Product Management", "Roadmapping", "User Research", "Product Analytics", "Stakeholder Management"], good: ["SQL", "A/B Testing", "Wireframing"],
    duties: ["Own the roadmap and priorities for your product area", "Talk to customers and turn findings into clear requirements", "Work with engineering and design from idea to launch", "Define success metrics and act on the results", "Align stakeholders on scope and trade-offs"] },
  { match: /back.?end|java|software|\bsde\b|full.?stack|developer|engineer/i, does: "design and run services that stay fast and reliable as usage grows", education: "BTech/BE or equivalent", must: ["Data Structures & Algorithms", "System Design", "REST APIs", "SQL"], good: ["AWS", "Docker", "Kafka"],
    duties: ["Design, build and run backend services and APIs", "Own features from design through production", "Improve performance, reliability and test coverage", "Review code and raise engineering standards", "Work with product and design on scope and trade-offs"] },
  { match: /sales|business development|account (?:executive|manager)/i, does: "win new accounts and grow revenue in your territory", education: "Any graduate, MBA preferred", must: ["B2B Sales", "Lead Generation", "Negotiation", "CRM"], good: ["Account Management", "Solution Selling", "Presentation Skills"],
    duties: ["Own and achieve revenue targets for your territory", "Build a healthy pipeline through prospecting and referrals", "Run discovery, demos, proposals and negotiation", "Build relationships with senior decision makers", "Keep forecasts and account records accurate in the CRM"] },
  { match: /\bhr\b|human resource|people partner|hrbp/i, does: "partner with business leaders on people decisions", education: "MBA in HR or equivalent", must: ["HR Business Partnering", "Employee Relations", "Performance Management", "Stakeholder Management"], good: ["HR Analytics", "HRMS", "Labour Law"],
    duties: ["Partner with leaders on workforce planning and organisation design", "Run performance and talent review cycles", "Resolve employee relations issues fairly and promptly", "Use people data to spot and act on attrition risks", "Coach managers on feedback and team health"] },
  { match: /talent|recruit/i, does: "bring strong people in quickly, with a good candidate experience", education: "Any graduate", must: ["Talent Acquisition", "Sourcing", "Stakeholder Management"], good: ["Campus Hiring", "HR Analytics"],
    duties: ["Run full-cycle hiring for assigned roles", "Build talent pipelines through direct sourcing", "Advise hiring managers on market, pay and process", "Track and improve funnel conversion and time to hire"] },
  { match: /financ|fp&a|account|audit|treasury/i, does: "give the business clear numbers and sound financial advice", education: "CA or MBA in Finance", must: ["Financial Analysis", "Budgeting", "Excel", "Accounting"], good: ["SAP", "Financial Modelling", "Power BI"],
    duties: ["Own budgeting, forecasting and monthly variance analysis", "Prepare management reports and explain what changed", "Partner with business teams on investment decisions", "Strengthen financial controls and compliance"] },
  { match: /marketing|growth|brand/i, does: "build demand and a brand that customers remember", education: "Any graduate, MBA preferred", must: ["Digital Marketing", "Performance Marketing", "Content Marketing"], good: ["SEO", "Product Analytics", "Brand Management"],
    duties: ["Plan and run campaigns across digital channels", "Own acquisition targets and marketing budget", "Test creatives, audiences and landing pages", "Report on performance and act on what works"] },
  { match: /operations|supply|logistics|warehouse|plant|production/i, does: "run daily operations well and keep improving cost, speed and quality", education: "Any graduate, BTech/BE or MBA preferred", must: ["Operations Management", "Process Improvement", "Stakeholder Management"], good: ["Lean Six Sigma", "Excel", "Inventory Management"],
    duties: ["Own daily operations and service levels", "Track cost, quality and turnaround, and fix root causes", "Manage vendors and field teams", "Lead process improvement projects"] },
];
const GENERIC: Family = { match: /./, does: "own outcomes and work closely with teams across the business", education: "Any graduate", must: ["Communication", "Stakeholder Management", "Problem Solving"], good: ["Excel", "Project Management"],
  duties: ["Own delivery of the core goals for this role", "Work with teams across the business to remove blockers", "Track progress with clear metrics and report regularly", "Suggest and lead process improvements"] };

const LEVEL_EXP: [RegExp, number, number][] = [
  [/intern|fresher|trainee|campus|entry/i, 0, 1], [/junior|associate|jr/i, 1, 3], [/director|vp|head/i, 12, 18],
  [/principal|staff|architect/i, 9, 14], [/lead|manager/i, 7, 11], [/senior|sr/i, 5, 8], [/mid|ii\b/i, 3, 6],
];
const NICE = /\b(good to have|nice to have|preferred|preferably|bonus|a plus|is plus|would be great|added advantage|desirable|optional)\b/i;
const FILLER = /^(?:(?:they|he|she|he\/she|person|candidate|this person|someone who|the person)\s+)?(?:(?:who\s+)?(?:will|should|must|needs? to|has to|have to|can|would|is expected to|we need (?:someone|a person) (?:who can |to )|responsible for|looking for someone (?:who can|to))\s+)+/i;
const VERB = /^(own|lead|build|design|develop|manage|drive|run|work|create|deliver|handle|mentor|improve|define|launch|maintain|support|partner|collaborate|analy[sz]e|plan|execute|scale|coordinate|report|hire|sell|close|grow|write|review|set|track|ensure|optimi[sz]e|automate|migrate|achieve|generate|present|negotiate|conduct|monitor|implement|be|take|coach|train|resolve|oversee|help|guide|architect)\b/i;

const uniq = (a: string[]) => [...new Map(a.map((x) => [x.toLowerCase(), x])).values()];
const sentence = (s: string) => s[0].toUpperCase() + s.slice(1);
const GERUND: Record<string, string> = { owning: "own", leading: "lead", building: "build", designing: "design", developing: "develop", managing: "manage", driving: "drive", running: "run", working: "work", creating: "create", handling: "handle", mentoring: "mentor", improving: "improve", closing: "close", hiring: "hire", scaling: "scale", launching: "launch", maintaining: "maintain" };

export function buildJd(i: JdInput): JdResult {
  const assumptions: string[] = [];
  const family = FAMILIES.find((f) => f.match.test(i.title)) ?? FAMILIES.find((f) => f.match.test(i.notes)) ?? GENERIC;
  const campus = i.track === "campus";
  const lines = i.notes.split(/\n|;|(?<=[a-z)])\.\s+/).map((l) => l.replace(/^\s*(?:[•●▪*·-]|\d+[.)])\s*/, "").trim()).filter((l) => l.length > 2);

  const range = i.notes.match(/(\d{1,2})\s*(?:-|–|to)\s*(\d{1,2})\s*\+?\s*(?:years?|yrs?)/i);
  const floor = i.notes.match(/(\d{1,2})\s*\+?\s*(?:years?|yrs?)/i);
  let min = 0, max = 0;
  if (range) [min, max] = [+range[1], +range[2]];
  else if (floor && !campus) [min, max] = [+floor[1], +floor[1] + 4];
  else if (campus) max = 1;
  else {
    const byLevel = LEVEL_EXP.find(([re]) => re.test(i.level)) ?? LEVEL_EXP.find(([re]) => re.test(i.title));
    [min, max] = byLevel ? [byLevel[1], byLevel[2]] : [3, 6];
    assumptions.push(`Experience set to ${min}–${max} years from the level. The notes did not give a range.`);
  }

  // Each clause decides must vs good on its own: "Java, Kafka; Docker preferred".
  let niceBlock = false, mustBlock = false;
  const must: string[] = [], good: string[] = [], duties: string[] = [];
  for (const line of lines) {
    const header = /^[^:]{3,40}:\s*$/.test(line);
    if (header) { niceBlock = NICE.test(line); mustBlock = /must|required|skills/i.test(line) && !niceBlock; continue; }
    if (/^must[- ]?have/i.test(line)) niceBlock = false;
    const skills = extractSkills(line, true);
    const at = line.search(NICE);
    if (at >= 0 || niceBlock) {
      // "X preferred" qualifies what precedes it, "Nice to have: X" what follows.
      const leads = at >= 0 && /^\s*[:,-]|^\s+\S/.test(line.slice(at).replace(NICE, "")) && at < 12;
      const cut = niceBlock || leads ? 0 : Math.max(line.lastIndexOf(",", at), line.lastIndexOf(" but ", at), line.lastIndexOf(". ", at));
      const nice = extractSkills(line.slice(Math.max(0, cut)), true);
      good.push(...nice);
      must.push(...skills.filter((s) => !nice.includes(s)));
      continue;
    }
    must.push(...skills);
    const words = line.split(/\s+/).length;
    const stripped = line.replace(FILLER, "").replace(/^\w+/, (w) => GERUND[w.toLowerCase()] ?? w).replace(/[.]$/, "");
    const about = /\b(ctc|lpa|budget|salary|years?|yrs|notice|location|office|hybrid|remote|degree|b\.?tech|mba)\b/i.test(line) && !VERB.test(stripped);
    if (words >= 3 && VERB.test(stripped) && !about && !mustBlock) duties.push(sentence(stripped));
  }
  const mustHave = uniq(must).slice(0, 10);
  if (mustHave.length < 3) {
    const add = family.must.filter((s) => !mustHave.includes(s) && !good.includes(s)).slice(0, 5 - mustHave.length);
    if (add.length) assumptions.push(`Suggested must-have skills: ${add.join(", ")}.`);
    mustHave.push(...add);
  }
  let goodHave = uniq(good).filter((s) => !mustHave.includes(s)).slice(0, 8);
  if (!goodHave.length) {
    goodHave = family.good.filter((s) => !mustHave.includes(s));
    if (goodHave.length) assumptions.push(`Suggested good-to-have skills: ${goodHave.join(", ")}.`);
  }
  const responsibilities = uniq(duties).slice(0, 8);
  if (responsibilities.length < 5) {
    const seen = new Set(responsibilities.flatMap(keywords));
    const add = family.duties.filter((d) => { const k = keywords(d); return k.filter((w) => seen.has(w)).length / k.length < 0.4; }).slice(0, 6 - responsibilities.length);
    if (add.length) assumptions.push(`${add.length} typical ${add.length === 1 ? "responsibility" : "responsibilities"} added for this kind of role.`);
    responsibilities.push(...add);
  }
  const payNote = i.notes.match(/(?:₹|rs\.?\s*)?\d+(?:\.\d+)?\s*(?:(?:-|–|to)\s*\d+(?:\.\d+)?)?\s*(?:lpa|lakhs?|cr\b|crores?)/i)?.[0].trim();
  const ctc = i.ctc || payNote || "";
  if (!ctc) assumptions.push("No CTC given. Add it before sharing the JD.");
  const location = i.location || i.notes.match(CITY)?.[1] || "";
  if (!location) assumptions.push("No location given.");
  const degrees = degreesIn(i.notes);
  const education = degrees.length ? degrees.join(" or ") : family.education;
  if (!degrees.length) assumptions.push(`Education set to "${education}".`);

  const mission = lines.find((l) => /\b(goal|mission|because|we are (?:building|launching|scaling|setting up)|new team|expanding)\b/i.test(l) && l.length > 25);
  const article = /^[aeiou]/i.test(i.title) ? "an" : "a";
  const overview = [
    `We are hiring ${article} ${i.title}${i.team ? ` for the ${i.team.replace(/\s+team$/i, "")} team` : ""}${location ? ` in ${location}` : ""}.`,
    `In this role, you will ${family.does}.`,
    mission ? `${sentence(mission.replace(/[.]$/, ""))}.` : "",
    campus ? "You will get structured training, a mentor and early ownership of real work." : `The role suits someone with ${max > min ? `${min}–${max}` : `${min}+`} years of experience${mustHave.length ? ` and strong ${mustHave.slice(0, 2).join(" and ")} skills` : ""}.`,
  ].filter(Boolean).join(" ");
  return { title: i.title, level: i.level, team: i.team, location, track: i.track, ctc, min_exp: min, max_exp: max, education, overview, responsibilities, must_have: mustHave, good_to_have: goodHave, assumptions };
}
