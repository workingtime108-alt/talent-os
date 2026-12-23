/**
 * One skill per line: `Canonical = alias, alias`. A `*` suffix means the plain name is also an
 * English word, so it only counts when capitalised or in a list. `!` means it only counts in a list.
 */
const RAW = `
Java
JavaScript = js, ecmascript
TypeScript = ts
Python
Go! = golang
C++ = cpp
C#  = c sharp, csharp
C!
R! = r programming, rstudio
Rust*
Ruby* = ruby on rails, rails
PHP = laravel
Kotlin
Swift*
Scala
SQL = t-sql, pl/sql, plsql
HTML = html5
CSS = css3, sass, scss
React* = react.js, reactjs
Next.js = nextjs
Redux
Angular = angularjs
Vue.js = vue, vuejs
Tailwind CSS = tailwind
React Native
Flutter*
Android
iOS
Node.js = nodejs, node js, node
Express* = express.js, expressjs
NestJS = nest.js
Spring Boot = springboot, spring framework
Hibernate* = jpa
Django
Flask*
FastAPI
.NET = dotnet, asp.net, .net core
GraphQL
REST APIs = rest api, restful, restful apis, rest services, api design, api development
gRPC
Microservices = micro services, microservice, microservices architecture
System Design = high level design, hld, lld, distributed systems, scalable systems
Data Structures & Algorithms = data structures, dsa, algorithms
Object-Oriented Programming = oops, oop, object oriented
MySQL
PostgreSQL = postgres
MongoDB = mongo
Redis
Cassandra
DynamoDB
Oracle*
Elasticsearch = elastic search, opensearch
Kafka = apache kafka
RabbitMQ
AWS = amazon web services, ec2, lambda
Azure = microsoft azure
GCP = google cloud, google cloud platform, bigquery
Docker = containerization, containerisation
Kubernetes = k8s, eks, gke
Terraform
Ansible
Jenkins
CI/CD = cicd, ci cd, continuous integration, github actions, gitlab ci
Git = github, gitlab, bitbucket
Linux = unix, shell scripting, bash
Prometheus = grafana
Observability = monitoring and alerting, datadog, new relic
Selenium
Test Automation = automation testing, cypress, playwright, appium
Unit Testing = junit, pytest, jest, tdd
Manual Testing = functional testing, regression testing
Agile = scrum, sprint planning, kanban
Jira
Machine Learning = ml, scikit-learn, sklearn, xgboost
Deep Learning = neural networks, tensorflow, pytorch, keras
NLP = natural language processing, transformers, spacy
LLMs = large language models, generative ai, genai, gen ai, langchain, prompt engineering, rag
Computer Vision = opencv
Statistics = statistical analysis, hypothesis testing, statistical modelling, statistical modeling
A/B Testing = ab testing, experimentation, a/b tests
Data Analysis = data analytics, exploratory data analysis
Data Visualization = data visualisation, dashboards, dashboarding
Pandas = numpy
Spark* = pyspark, apache spark
Airflow
Hadoop = hive
ETL = data pipelines, data pipeline, elt
Data Warehousing = snowflake, redshift, data warehouse
dbt
Tableau
Power BI = powerbi
Excel* = advanced excel, ms excel, microsoft excel, vlookup, pivot tables
MLOps = model deployment, mlflow
Product Management = product manager, product owner
Product Strategy = product vision
Roadmapping = roadmap, product roadmap, roadmaps
User Research = user interviews, customer interviews, usability testing
PRDs = prd, product requirements, brd, user stories
Product Analytics = mixpanel, amplitude, google analytics, clevertap
Prioritization = prioritisation, backlog
Go-to-Market = gtm, go to market, product launch, product launches
Wireframing = figma, prototyping, balsamiq
UX Design = ui/ux, user experience, interaction design
Growth* = growth experiments, growth hacking
B2B Sales = b2b, enterprise sales, corporate sales, institutional sales
SaaS Sales = saas
Solution Selling = consultative selling, consultative sales, value selling
Lead Generation = prospecting, lead gen, cold calling
Negotiation = contract negotiation, negotiations, negotiating
Account Management = key account management, kam, client servicing, key accounts
CRM = salesforce, hubspot, zoho crm, zoho
Pipeline Management = sales pipeline, sales forecasting, forecasting
Channel Sales = distributor management, channel partners, dealer network, partner sales
Quota Achievement = quota, sales targets, target achievement
Territory Management = area sales, territory
Presentation Skills = presentations, presentation, executive presentations
Digital Marketing = online marketing
SEO = search engine optimization
Performance Marketing = google ads, meta ads, facebook ads, sem, ppc
Content Marketing = content strategy, content writing, copywriting
Brand Management = branding, brand strategy
Social Media Marketing = social media
Market Research = competitor analysis, competitive analysis
Email Marketing = mailchimp
Talent Acquisition = recruitment, recruiting, hiring
Sourcing* = boolean search, naukri, linkedin recruiter
Campus Hiring = campus recruitment, campus relations
Employee Engagement = engagement initiatives, engagement surveys
Employee Relations = grievance handling, grievance, er cases, disciplinary
Performance Management = pms, appraisals, appraisal, performance reviews, okrs
HR Business Partnering = hrbp, hr business partner, business partnering
HR Operations = hr ops, employee lifecycle, onboarding
Compensation & Benefits = c&b, compensation and benefits, compensation benchmarking
Payroll
HR Analytics = people analytics, attrition analysis, hr metrics
Labour Law = labour laws, labor law, statutory compliance, posh, industrial relations
Learning & Development = l&d, learning and development, training programs
Organisation Development = organization development, od interventions, change management
HRMS = darwinbox, workday, successfactors, keka, greythr
Financial Modelling = financial modeling, valuation, dcf
Financial Analysis = fp&a, variance analysis, mis reporting, mis
Budgeting = budgets, budget planning
Accounting = tally, general ledger, bookkeeping, financial reporting
Taxation = gst, tds, direct tax, indirect tax
Audit = auditing, internal audit, statutory audit
SAP* = sap fico, sap mm, s/4hana
Treasury = cash flow management, working capital
Risk Management = risk assessment, credit risk
Corporate Finance = fundraising, m&a
Operations Management = operations, process excellence
Supply Chain = scm, supply chain management, procurement, vendor management
Logistics = warehousing, last mile
Inventory Management = inventory planning, inventory
Lean Six Sigma = six sigma, kaizen, lean manufacturing, 5s
Project Management = program management, pmp
Process Improvement = process optimization, process optimisation
Customer Success = customer support, customer service, csat, nps
AutoCAD = auto cad
SolidWorks = solid works, catia, creo
MATLAB = simulink
ANSYS = finite element analysis, fea
CAD = cad modelling, cad modeling
Manufacturing = production planning, shop floor
Quality Control = quality assurance, qa/qc, iso 9001
PLC = scada, plc programming
Embedded Systems = embedded c, microcontrollers, arduino, raspberry pi
Circuit Design = pcb design, vlsi, verilog
IoT = internet of things
Thermodynamics
Stakeholder Management = stakeholder engagement, cross-functional, cross functional
Communication = communication skills, verbal communication, written communication
Leadership = team leadership, led a team, team lead, people management, team management
Mentoring = mentored, coaching
Problem Solving = problem-solving, analytical skills, analytical thinking
Teamwork = team player, collaboration
Business Analysis = business analyst, requirement gathering, requirements gathering
Case Competitions = case competition, case study competition
Cybersecurity = information security, penetration testing, vapt, siem
Payments = upi, payment gateway, payment systems
`;

/** Skills close enough that one is partial evidence for another. */
const RELATED: string[][] = [
  ["Java", "Kotlin", "Scala", "C#"], ["Spring Boot", ".NET", "NestJS", "Django", "FastAPI", "Express", "Node.js", "Flask"],
  ["React", "Vue.js", "Angular", "Next.js"], ["React Native", "Flutter", "Android", "iOS"], ["JavaScript", "TypeScript"],
  ["MySQL", "PostgreSQL", "SQL", "Oracle"], ["MongoDB", "DynamoDB", "Cassandra"], ["Kafka", "RabbitMQ"],
  ["AWS", "Azure", "GCP"], ["Docker", "Kubernetes"], ["Terraform", "Ansible"], ["REST APIs", "GraphQL", "gRPC", "Microservices"],
  ["System Design", "Microservices"], ["Machine Learning", "Deep Learning", "NLP", "Computer Vision", "LLMs"],
  ["Statistics", "A/B Testing", "Data Analysis"], ["Tableau", "Power BI", "Data Visualization"], ["Spark", "Hadoop"],
  ["ETL", "Airflow", "dbt", "Data Warehousing"], ["Python", "R"], ["Roadmapping", "Product Strategy", "Prioritization"],
  ["PRDs", "Business Analysis"], ["User Research", "Market Research", "UX Design"], ["Product Analytics", "Data Analysis"],
  ["B2B Sales", "SaaS Sales", "Solution Selling", "Channel Sales"], ["Account Management", "Customer Success"],
  ["Lead Generation", "Pipeline Management"], ["Quota Achievement", "Territory Management"],
  ["HR Business Partnering", "Employee Relations", "Employee Engagement"], ["HR Operations", "HRMS", "Payroll"],
  ["Performance Management", "Learning & Development", "Organisation Development"], ["Talent Acquisition", "Campus Hiring", "Sourcing"],
  ["Financial Modelling", "Financial Analysis", "Budgeting"], ["Accounting", "Taxation", "Audit"],
  ["AutoCAD", "SolidWorks", "CAD"], ["Manufacturing", "Lean Six Sigma", "Quality Control"],
  ["Supply Chain", "Logistics", "Inventory Management"], ["PLC", "Embedded Systems", "IoT"],
  ["Leadership", "Mentoring", "Stakeholder Management"], ["Communication", "Presentation Skills"],
  ["Performance Marketing", "Digital Marketing", "SEO"], ["Selenium", "Test Automation"],
];

export type Skill = { name: string; aliases: string[]; guard: "" | "*" | "!" };

export const SKILLS: Skill[] = RAW.trim().split("\n").map((line) => {
  const [head, tail = ""] = line.split(/\s+=\s*|\s*=\s+/);
  const guard = /[*!]$/.test(head) ? (head.slice(-1) as "*" | "!") : "";
  return { name: guard ? head.slice(0, -1) : head.trim(), guard, aliases: tail.split(",").map((a) => a.trim()).filter(Boolean) };
});

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const bounded = (s: string) => `(?<![\\w+#.])${esc(s).replace(/ /g, "[\\s-]+")}(?![\\w+#])`;
const DELIM_BEFORE = "(?<=(?:^|[,;|/•·:(\\n])[ \\t]*)";
const DELIM_AFTER = "(?=[ \\t]*(?:[,;|/)\\n]|$))";

type Matcher = { name: string; strict: RegExp[]; loose: RegExp[] };
const MATCHERS: Matcher[] = SKILLS.map((s) => {
  const aliases = s.aliases.map((a) => new RegExp(bounded(a), "gi"));
  const plain = new RegExp(bounded(s.name), "gi");
  const inList = new RegExp(`${DELIM_BEFORE}${esc(s.name)}${DELIM_AFTER}`, "gi");
  const strict =
    s.guard === "!" ? [inList, ...aliases]
    : s.guard === "*" ? [new RegExp(`(?<![.!?•]\\s*|^\\s*)${bounded(s.name)}`, "gm"), inList, ...aliases]
    : [plain, ...aliases];
  return { name: s.name, strict, loose: s.guard === "!" ? strict : [plain, ...aliases] };
});
const BY_NAME = new Map(MATCHERS.map((m) => [m.name.toLowerCase(), m]));
const SKILL_BY_NAME = new Map(SKILLS.map((s) => [s.name.toLowerCase(), s]));

const NEGATED = /\b(?:no|without|lacks?|not|never)\s+(?:\w+\s+){0,3}$/i;

function positions(text: string, regexes: RegExp[]): number[] {
  const found = new Set<number>();
  for (const re of regexes) {
    for (const m of text.matchAll(re)) {
      if (!NEGATED.test(text.slice(Math.max(0, m.index - 40), m.index))) found.add(m.index);
    }
  }
  return [...found].sort((a, b) => a - b);
}

/** Canonical name for a free-text skill, or null when it is not in the taxonomy. */
export function canonical(term: string): string | null {
  const t = term.trim().toLowerCase();
  if (SKILL_BY_NAME.has(t)) return SKILL_BY_NAME.get(t)!.name;
  const exact = SKILLS.find((s) => s.aliases.some((a) => a.toLowerCase() === t));
  if (exact) return exact.name;
  if (t.split(/\s+/).length > 5) return null;
  // "Strong Java fundamentals" is still Java, but only when exactly one skill is named.
  const hits = extractSkills(term, true);
  return hits.length === 1 ? hits[0] : null;
}

export function aliasesOf(name: string): string[] {
  return SKILL_BY_NAME.get(name.toLowerCase())?.aliases ?? [];
}

export function extractSkills(text: string, loose = false): string[] {
  return MATCHERS.map((m) => ({ name: m.name, at: positions(text, loose ? m.loose : m.strict)[0] }))
    .filter((m) => m.at !== undefined)
    .sort((a, b) => a.at - b.at)
    .map((m) => m.name);
}

const STOP = new Set("a an and or of in with for the to on at strong good excellent proven experience knowledge skills skill ability hands-on understanding working using years year plus etc sound solid basic advanced exposure familiarity".split(" "));
export const stem = (w: string) => w.replace(/(?:ization|isation|ations?|ings?|ers?|ed|es|s|ment)$/i, "");
export function keywords(text: string): string[] {
  return (text.toLowerCase().match(/[a-z][a-z0-9+#.&/-]*/g) ?? []).filter((w) => w.length > 1 && !STOP.has(w)).map((w) => w.replace(/\.$/, ""));
}

/** Where a required skill shows up in a text. Terms outside the taxonomy match on their own words. */
export function findSkill(text: string, term: string): { mentions: number[]; partial: string | null } {
  const name = canonical(term);
  if (name) {
    const mentions = positions(text, BY_NAME.get(name.toLowerCase())!.strict);
    if (mentions.length) return { mentions, partial: null };
    const near = RELATED.filter((g) => g.includes(name)).flat().filter((n) => n !== name)
      .find((n) => positions(text, BY_NAME.get(n.toLowerCase())!.strict).length > 0);
    return { mentions: [], partial: near ?? null };
  }
  const direct = positions(text, [new RegExp(bounded(term.trim()), "gi")]);
  if (direct.length) return { mentions: direct, partial: null };
  const words = [...new Set(keywords(term))];
  if (!words.length) return { mentions: [], partial: null };
  const hits = words.map((w) => text.search(new RegExp(`(?<![\\w])${esc(stem(w).length > 2 ? stem(w) : w)}`, "i")));
  const found = hits.filter((h) => h >= 0);
  if (words.length > 1 && found.length === words.length) return { mentions: [found[0]], partial: null };
  if (words.length > 1 && found.length / words.length >= 0.6) return { mentions: [], partial: words.filter((_, i) => hits[i] >= 0).join(" ") };
  return { mentions: [], partial: null };
}

const DOMAINS: Record<string, RegExp> = {
  fintech: /\b(fintech|payments?|upi|lending|nbfc|neobank|wallets?)\b/i,
  banking: /\b(banking|bank|bfsi|insurance|wealth)\b/i,
  "e-commerce": /\b(e-?commerce|marketplace|quick commerce|d2c|retail|catalog(?:ue)?)\b/i,
  SaaS: /\b(saas|b2b software|multi-tenant|subscription)\b/i,
  edtech: /\b(edtech|e-?learning|learners)\b/i,
  healthcare: /\b(health ?care|healthtech|pharma|hospitals?|clinical)\b/i,
  logistics: /\b(logistics|supply chain|last[- ]mile|warehous\w+|fleet)\b/i,
  manufacturing: /\b(manufacturing|plant|automotive|shop ?floor|production line)\b/i,
  "IT services": /\b(it services|consulting services|client delivery)\b/i,
  mobility: /\b(mobility|ride[- ]hailing|ev\b|electric vehicles?)\b/i,
  FMCG: /\b(fmcg|consumer goods|general trade|modern trade)\b/i,
};
export const domainsIn = (text: string) => Object.keys(DOMAINS).filter((d) => DOMAINS[d].test(text));
