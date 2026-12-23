import type { Analysis, Brief, Competency, InterviewKit, Question, Recommendation, Role, Round } from "../types";
import { list, yrs } from "./match";
import { canonical } from "./skills";

type RoleLike = Pick<Role, "title" | "track" | "level" | "location" | "ctc" | "must_have" | "good_to_have" | "responsibilities" | "min_exp" | "max_exp">;
export type CandidateLike = {
  name: string; current_company: string; current_title: string; experience: number; college: string; ctc: string; expected_ctc: string;
  notice_period: string; location: string; analysis: Analysis | null;
};

const SKILL_Q: Record<string, [string, string]> = {
  Java: ["How do you find and fix a memory leak in a running Java service?", "Uses heap dumps and GC logs, names likely causes such as static caches or unclosed resources, and confirms the fix under load."],
  "Spring Boot": ["How does Spring manage transactions, and when has @Transactional surprised you?", "Explains proxies and self-invocation, propagation levels and rollback rules, with a real example."],
  Python: ["When would you use threads, processes or asyncio in Python?", "Ties the choice to I/O or CPU work, explains the GIL, and mentions trade-offs in debugging and memory."],
  "Node.js": ["What blocks the Node.js event loop, and how would you detect it?", "Names CPU-heavy or sync work, measures event loop lag, and moves work to workers or a queue."],
  JavaScript: ["Explain closures with an example where they caused or solved a real problem.", "Gives a correct definition and a practical case such as stale state in callbacks or data privacy."],
  TypeScript: ["How do you type data that arrives from an external API?", "Treats it as unknown, validates at the boundary, and avoids casting with `any`."],
  React: ["A React page is slow on every keystroke. How do you diagnose it?", "Profiles first, finds needless re-renders, then moves state down or memoises with a clear reason."],
  SQL: ["A query that was fast is now slow in production. Walk me through your steps.", "Reads the execution plan, checks indexes, row estimates and data growth, then tests a specific change."],
  PostgreSQL: ["How do you choose an index in PostgreSQL, and when does one hurt?", "Discusses column order, selectivity and partial indexes, plus the write and storage cost."],
  MongoDB: ["When do you embed documents and when do you reference them?", "Decides from read patterns, document growth and consistency needs, with an example."],
  Redis: ["How do you keep a cache and a database consistent?", "Compares expiry, write-through and invalidation, and covers stampedes and acceptable staleness."],
  Kafka: ["How do you handle duplicate and out-of-order messages in Kafka?", "Covers partition keys, consumer offsets and idempotent processing, with failure cases."],
  Microservices: ["Describe a time a service boundary turned out to be wrong. What did you do?", "Explains the coupling symptoms, the cost, and a gradual migration instead of a rewrite."],
  "System Design": ["Design a payment status service that handles 5,000 requests per second. What do you clarify first?", "Clarifies consistency, latency and failure needs before drawing, then handles retries and idempotency."],
  "REST APIs": ["How do you change an API that external clients already depend on?", "Keeps changes additive, versions when needed, communicates deprecation and tracks usage."],
  "Data Structures & Algorithms": ["Find the first non-repeating character in a stream. How would you do it and what does it cost?", "Reaches a hash map with a queue or linked list, and states time and space cost correctly."],
  AWS: ["How would you cut a 40% rise in the monthly AWS bill without hurting reliability?", "Breaks cost down by service first, then right-sizes, uses savings plans and sets alerts."],
  Docker: ["How do you make a container image smaller and safer?", "Uses multi-stage builds, minimal base images, non-root users and image scanning."],
  Kubernetes: ["A pod keeps restarting in production. What do you check, in order?", "Checks events, previous logs, probes, memory limits and recent changes in a logical order."],
  "CI/CD": ["How would you make a 40-minute build pipeline faster without losing safety?", "Measures stages first, then caches, runs tests in parallel and keeps a fast gate before merge."],
  Terraform: ["How do you manage Terraform state and drift across a team?", "Uses remote locked state, plan reviews and regular drift checks."],
  "Machine Learning": ["Your model scored well offline but failed in production. How do you investigate?", "Checks leakage, feature mismatch, drift and metric choice before changing the model."],
  Statistics: ["How do you decide the sample size for an experiment?", "Links effect size, power, significance and baseline rate, and avoids stopping early."],
  "A/B Testing": ["An A/B test shows a 2% lift with p = 0.06. What do you recommend?", "Discusses uncertainty, cost of being wrong, guardrail metrics and pre-agreed rules."],
  NLP: ["How would you classify support tickets with only 500 labelled examples?", "Starts with a baseline, uses pre-trained models, checks class balance and plans labelling."],
  "Product Management": ["Tell me about a product you decided not to build. How did you reach that decision?", "Uses customer evidence and opportunity cost, and explains how stakeholders were brought along."],
  Roadmapping: ["Three leaders each want their item first next quarter. How do you decide?", "Returns to shared goals, compares impact and effort openly, and communicates what will not happen."],
  "User Research": ["Describe a customer insight that changed your plan.", "Describes who was interviewed, what was surprising, and what changed as a result."],
  "Product Analytics": ["Activation dropped 15% this week. What do you look at first?", "Rules out tracking errors, segments by cohort and platform, then forms testable hypotheses."],
  "B2B Sales": ["Walk me through the largest deal you closed, from first contact to signature.", "Names the buyers, their problem, the obstacles, their own role and the final value."],
  "Lead Generation": ["You have a new territory and no warm leads. What do you do in the first 30 days?", "Defines the ideal customer, builds a target list, sets activity numbers and tests messages."],
  Negotiation: ["A customer will sign today if you give 25% off. What do you do?", "Finds the real objection, trades instead of giving, and protects value and approval limits."],
  "Account Management": ["How did you save an account that was about to leave?", "Found the root cause, brought in the right people and measured the recovery."],
  CRM: ["How do you keep your forecast accurate?", "Uses clear stage criteria, weekly reviews and evidence for each deal, not optimism."],
  "HR Business Partnering": ["A business head wants to exit a strong performer quickly. How do you handle it?", "Finds the facts, checks fairness and policy, and challenges the leader with respect."],
  "Employee Relations": ["Describe a sensitive grievance you handled from complaint to closure.", "Keeps it confidential, hears both sides, documents, and follows policy and POSH law where relevant."],
  "Performance Management": ["How do you deal with a manager who rates everyone the same?", "Uses examples and calibration, coaches the manager, and explains the effect on the team."],
  "HR Analytics": ["Attrition rose from 14% to 22% in one team. How do you investigate?", "Segments by tenure, manager and pay, combines data with stay and exit interviews."],
  "Financial Modelling": ["Which three assumptions matter most in a model you built, and how did you test them?", "Names the drivers, shows sensitivity ranges and links them to a decision."],
  "Financial Analysis": ["EBITDA missed plan by 12%. How do you explain it to the CEO?", "Splits volume, price, mix and cost, separates one-offs, and ends with actions."],
  Excel: ["Describe the most useful spreadsheet you built. How did you prevent errors?", "Separates inputs from logic, adds checks and explains the decision it supported."],
  AutoCAD: ["How do you check a drawing before it goes to the shop floor?", "Covers dimensions, tolerances, revision control and a review with production."],
  Manufacturing: ["Rejections on a line doubled overnight. What do you check?", "Contains the issue, then checks people, machine, material and method with data."],
  "Data Analysis": ["Tell me about an analysis that changed a decision.", "States the question, the method, the finding and what was done differently."],
  "Stakeholder Management": ["Tell me about a time a senior stakeholder disagreed with you. What happened?", "Listened first, used evidence, and kept the relationship whatever the outcome."],
  Leadership: ["Tell me about someone you helped grow, and someone it did not work out with.", "Gives specific feedback examples and owns their part in both outcomes."],
};
function skillQuestion(raw: string): [string, string] {
  const name = canonical(raw) ?? raw;
  return SKILL_Q[name] ?? [`Tell me about the hardest problem you solved using ${name}. What made it hard?`, `Describes their own part, why ${name} was the right choice, what they tried and a measurable result.`];
}

const anchors = (a: string, b: string, c: string) => ({ 1: a, 3: b, 5: c });
const COMP: Record<string, Omit<Competency, "weight">> = {
  comm: { name: "Communication", anchors: anchors("Unclear, or does not answer the question", "Clear, needs some follow-up questions", "Concise, structured and adapts to the listener") },
  motive: { name: "Motivation & role fit", anchors: anchors("Cannot say why this role", "Interested, with general reasons", "Specific reasons that match the role and career path") },
  logistics: { name: "Pay, notice & location fit", anchors: anchors("Major mismatch on pay, notice or location", "Small gap that can be negotiated", "Fully aligned and can join in time") },
  stability: { name: "Career story & stability", anchors: anchors("Frequent moves with no clear reasons", "Mostly consistent, some gaps to verify", "Clear progression with well-explained moves") },
  depth: { name: "Technical / functional depth", anchors: anchors("Definitions only, no applied knowledge", "Solid on daily work, limited on trade-offs", "Explains trade-offs, failures and alternatives from experience") },
  solve: { name: "Problem solving", anchors: anchors("Jumps to an answer or gets stuck", "Structured with some prompting", "Clarifies, structures, tests assumptions and concludes") },
  exec: { name: "Execution & ownership", anchors: anchors("Describes team work only, own part unclear", "Delivered assigned work reliably", "Owned outcomes end to end with measurable results") },
  collab: { name: "Collaboration", anchors: anchors("Blames others or works alone", "Works well within own team", "Aligns people across teams and handles conflict well") },
  lead: { name: "Leadership & judgement", anchors: anchors("No examples of influence", "Leads small pieces of work", "Sets direction, makes hard calls and develops others") },
  vision: { name: "Business understanding", anchors: anchors("Cannot link work to the business", "Knows the main metrics", "Connects decisions to customers, revenue and cost") },
  basics: { name: "Fundamentals", anchors: anchors("Weak on core subjects", "Good on basics, unsure on application", "Strong basics applied to new problems") },
  learn: { name: "Learning ability", anchors: anchors("Little evidence of self-learning", "Learns when guided", "Learns fast alone and can show what they built") },
  project: { name: "Projects & internships", anchors: anchors("Cannot explain own project", "Explains own part clearly", "Explains choices, results and what to improve") },
};
const PLAN: Record<Round, [keyof typeof COMP, number][]> = {
  "HR Screening": [["comm", 25], ["motive", 30], ["stability", 20], ["logistics", 25]],
  "Technical / Functional": [["depth", 40], ["solve", 25], ["exec", 20], ["comm", 15]],
  "Hiring Manager": [["exec", 30], ["lead", 25], ["vision", 20], ["collab", 25]],
  "Campus / Fresher": [["basics", 30], ["solve", 25], ["project", 20], ["learn", 15], ["comm", 10]],
};

export function buildKit(role: RoleLike, round: Round, c: CandidateLike | null): InterviewKit {
  const q: Question[] = [];
  const add = (key: keyof typeof COMP, question: string, good: string, why?: string) => q.push({ competency: COMP[key].name, question, good, ...(why ? { why } : {}) });
  const duty = (n: number) => role.responsibilities[n]?.replace(/[.;]$/, "");
  const low = (s: string) => s[0].toLowerCase() + s.slice(1);
  const a = c?.analysis;
  const first = c?.name.split(" ")[0];

  if (round === "HR Screening") {
    add("comm", "Walk me through your career in about three minutes, focusing on the last two roles.", "Structured, stays on time, and highlights outcomes over tasks.");
    add("motive", `What made you interested in this ${role.title} role?`, "Refers to specifics of the role or company and links them to their next career step.");
    add("motive", `${duty(0) ? `This role will ${low(duty(0)!)}. ` : ""}What would you need from us to do that well?`, "Has thought about the job, and asks sensible questions about team, goals and support.");
    add("stability", "What led to each of your job changes?", "Consistent, forward-looking reasons without blaming past employers.");
    add("logistics", `What are your current and expected CTC, and how flexible are you?${role.ctc ? ` (Budget: ${role.ctc})` : ""}`, "Gives fixed and variable clearly, and expectations fall within or near the budget.");
    add("logistics", `What is your notice period, and are you comfortable working from ${role.location || "our office"}?`, "Clear last working day, buyout option known, no unresolved location concerns.");
    add("logistics", "Are you interviewing elsewhere or holding any offers?", "Open about timelines and what will drive the decision.");
  } else if (round === "Technical / Functional") {
    role.must_have.slice(0, 5).forEach((s) => add("depth", ...skillQuestion(s)));
    if (role.good_to_have[0]) add("depth", ...skillQuestion(role.good_to_have[0]));
    if (duty(0)) add("solve", `Suppose you had to ${low(duty(0)!)} here, starting Monday. What would your first two weeks look like?`, "Clarifies goals and constraints first, orders the work, and names risks.");
    add("solve", "Describe a time your first solution was wrong. How did you find out?", "Honest about the mistake, used data to spot it, and changed the approach.");
    add("exec", "Which piece of work are you most proud of, and what was your exact part in it?", "Separates own contribution from the team's and gives a measurable result.");
    add("comm", "Explain a complex part of your current work as if I were a new joiner.", "Uses plain words, checks understanding and avoids jargon.");
  } else if (round === "Hiring Manager") {
    [0, 1].forEach((n) => duty(n) && add("exec", `A key part of this job is to ${low(duty(n)!)}. When have you done something similar, and what was the result?`, "A closely related example with scope, own actions and measurable outcome."));
    add("lead", "Tell me about a difficult decision you made without enough information.", "Explains the options, the risk, how they decided and what they learned.");
    add("lead", "How have you raised the standard of a team you worked in?", "Specific change they started, how others adopted it, and the effect.");
    add("vision", `If you joined as ${role.title}, how would we know in six months that you were succeeding?`, "Proposes measurable outcomes linked to business goals.");
    add("vision", "Which business metric did your last role affect most, and how?", "Knows the number, how it moved and their part in moving it.");
    add("collab", "Tell me about a conflict with another team. How did it end?", "Understood the other side, found a workable agreement and kept trust.");
  } else {
    role.must_have.slice(0, 3).forEach((s) => {
      const known = SKILL_Q[canonical(s) ?? s];
      if (known) add("basics", ...known);
      else add("basics", `What have you studied or practised in ${s}? Give me one example of applying it.`, "Correct basics and a concrete example from class, a project or an internship.");
    });
    add("basics", "Which subject did you enjoy most, and where is it used in industry?", "Explains the core idea simply and connects it to a real use.");
    add("solve", "Estimate how many cups of tea are sold in your city each day.", "States assumptions, breaks the problem down and checks the result makes sense.");
    add("project", "Take me through your main project or internship. What did you do yourself?", "Clear on own part, choices made, results and what they would improve.");
    add("learn", "What have you taught yourself in the last six months?", "Names something specific, how they learned it and what they made with it.");
    add("comm", "Tell me about a time you worked with a teammate who was not contributing.", "Spoke directly and fairly, tried to help, and got the work done.");
  }
  if (c && a && first) {
    const why = `Specific to ${first}`;
    const main: keyof typeof COMP = round === "HR Screening" ? "stability" : round === "Technical / Functional" ? "depth" : round === "Hiring Manager" ? "exec" : "project";
    if (a.highlights[0]) add(main, `Your resume says: "${a.highlights[0]}". How was that measured, and what was your part?`, "Knows the baseline, the method and their own contribution without hesitation.", why);
    if (round !== "HR Screening" && a.missing[0]) add(round === "Campus / Fresher" ? "learn" : main, `The role needs ${a.missing[0]}, which I did not see on your resume. What exposure have you had?`, "Honest about the gap, with related experience or a credible plan to learn it.", why);
    const flag = a.flags.find((f) => !/^No measurable/.test(f) && (round === "HR Screening" || !/^Notice/.test(f)));
    if (flag && (round === "HR Screening" || round === "Hiring Manager")) add(round === "HR Screening" ? (/^Notice/.test(flag) ? "logistics" : "stability") : "exec", flagQuestion(flag), "Direct, consistent explanation that can be verified.", why);
  }
  return { questions: q, competencies: PLAN[round].map(([k, weight]) => ({ ...COMP[k], weight })), engine: "builtin" };
}

function flagQuestion(flag: string): string {
  if (/^Notice/.test(flag)) return "Your notice period is long. Is a buyout or early release possible?";
  if (/^Gap/.test(flag)) return `I noticed a ${flag.replace(/^Gap of /, "gap of ")}. What were you doing in that time?`;
  if (/^States/.test(flag)) return "Can you take me through your exact dates at each company, so I have your total experience right?";
  if (/stints/.test(flag)) return "A few of your roles were short. What happened in each case?";
  return `${flag}. Can you tell me more?`;
}

export function evaluate(competencies: Competency[], ratings: Record<string, { score: number }>): { overall: number; recommendation: Recommendation; complete: boolean } {
  const rated = competencies.filter((c) => (ratings[c.name]?.score ?? 0) > 0);
  const weight = rated.reduce((n, c) => n + c.weight, 0);
  const overall = weight ? Math.round((rated.reduce((n, c) => n + c.weight * ratings[c.name].score, 0) / weight) * 100) / 100 : 0;
  const lowest = Math.min(...rated.map((c) => ratings[c.name].score));
  // One very weak competency should not be hidden by a good average.
  const recommendation: Recommendation = overall >= 4.2 && lowest >= 3 ? "Strong Hire" : overall >= 3.2 && lowest >= 2 ? "Hire" : "No Hire";
  return { overall, recommendation, complete: rated.length === competencies.length };
}

export function buildBrief(role: RoleLike, c: CandidateLike, round: Round): Brief {
  const a = c.analysis;
  const facts = [
    { label: "Current role", value: [c.current_title, c.current_company].filter(Boolean).join(", ") },
    { label: "Experience", value: role.track === "campus" ? "Fresher" : c.experience ? yrs(c.experience) : "" },
    { label: "College", value: c.college }, { label: "Location", value: c.location }, { label: "Notice period", value: c.notice_period },
  ].filter((f) => f.value);
  const focus: string[] = [];
  const thin = a?.matched.filter((m) => m.note.startsWith("Only")).map((m) => m.skill) ?? [];
  if (a?.missing.length) focus.push(`Check exposure to ${list(a.missing)}. The resume shows no evidence.`);
  if (a?.partial.length) focus.push(`Test depth in ${list(a.partial.map((p) => p.skill), 3)}. Only related experience was found.`);
  if (thin.length) focus.push(`Ask for real examples of ${list(thin)}. Listed as skills but not tied to any role.`);
  const proven = a?.matched.filter((m) => m.note.startsWith("Used")).map((m) => m.skill) ?? role.must_have;
  if (proven.length) focus.push(`Go deep on ${list(proven, 3)}. ${a ? "This is the strongest claim on the resume." : "These are core to the role."}`);
  if (role.responsibilities[0]) focus.push(`Look for proof of similar work: "${role.responsibilities[0].replace(/[.]$/, "")}".`);
  const kit = buildKit(role, round, c);
  const own = kit.questions.filter((q) => q.why), rest = kit.questions.filter((q) => !q.why);
  return {
    headline: a?.summary ?? `${c.name} is being considered for ${role.title}. Add a resume to get a fit score.`,
    facts, highlights: a?.highlights.length ? a.highlights : (a?.strengths ?? []), focus: focus.slice(0, 5), flags: a?.flags ?? [],
    questions: [...own, ...rest].slice(0, 5).map((q) => q.question), engine: "builtin",
  };
}
