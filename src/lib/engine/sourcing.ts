import type { SearchString, SourcingResult } from "../types";
import { aliasesOf, canonical } from "./skills";

export type SourcingInput = {
  title: string; skills: string[]; min_exp: number; max_exp: number; locations: string[];
  companies: string[]; colleges: string[]; exclude: string[];
};

const TITLES: [RegExp, string[]][] = [
  [/front.?end|react|ui engineer/i, ["Frontend Engineer", "Frontend Developer", "UI Engineer", "React Developer"]],
  [/full.?stack/i, ["Full Stack Engineer", "Full Stack Developer", "Software Engineer"]],
  [/data scien|machine learning|ml engineer/i, ["Data Scientist", "Machine Learning Engineer", "Applied Scientist"]],
  [/data engineer/i, ["Data Engineer", "Big Data Engineer", "ETL Developer"]],
  [/data analyst|business analyst/i, ["Data Analyst", "Business Analyst", "Product Analyst"]],
  [/devops|sre|platform engineer|reliability/i, ["DevOps Engineer", "Site Reliability Engineer", "Platform Engineer"]],
  [/\bqa\b|sdet|test engineer/i, ["SDET", "QA Engineer", "Test Automation Engineer"]],
  [/back.?end|java|software (?:engineer|developer)|\bsde\b/i, ["Backend Engineer", "Backend Developer", "Software Engineer", "SDE"]],
  [/product manager|product owner/i, ["Product Manager", "Product Owner", "Associate Product Manager"]],
  [/designer|ux/i, ["Product Designer", "UX Designer", "UI/UX Designer"]],
  [/sales|business development|account executive/i, ["Sales Manager", "Business Development Manager", "Key Account Manager", "Account Executive"]],
  [/hr business|hrbp/i, ["HR Business Partner", "HRBP", "HR Manager"]],
  [/talent|recruit/i, ["Talent Acquisition Specialist", "Technical Recruiter", "Recruiter"]],
  [/finance|fp&a|accountant/i, ["Finance Manager", "FP&A Manager", "Financial Analyst"]],
  [/marketing|growth/i, ["Marketing Manager", "Growth Manager", "Digital Marketing Manager"]],
  [/supply|logistics|operations/i, ["Operations Manager", "Supply Chain Manager", "Program Manager"]],
  [/graduate engineer|\bget\b/i, ["Graduate Engineer Trainee", "Engineering Intern", "Trainee Engineer"]],
  [/management trainee|\bmt\b/i, ["Management Trainee", "MBA Intern", "Summer Intern"]],
];
const PLACES: Record<string, string[]> = {
  "delhi ncr": ["Delhi", "Gurgaon", "Gurugram", "Noida"], delhi: ["Delhi", "New Delhi"], ncr: ["Delhi", "Gurgaon", "Gurugram", "Noida"],
  bengaluru: ["Bengaluru", "Bangalore"], bangalore: ["Bengaluru", "Bangalore"], gurugram: ["Gurugram", "Gurgaon"], gurgaon: ["Gurugram", "Gurgaon"],
  mumbai: ["Mumbai", "Navi Mumbai", "Thane"], chennai: ["Chennai"], kolkata: ["Kolkata"], hyderabad: ["Hyderabad", "Secunderabad"],
};
const LANGUAGES = ["Java", "Python", "JavaScript", "TypeScript", "Go", "C++", "C#", "Rust", "Ruby", "PHP", "Kotlin", "Swift", "Scala", "R", "C"];
const SENIORITY = /\b(senior|sr\.?|lead|principal|staff|junior|jr\.?|associate|assistant|[ivx]+|\d+)\b/gi;

const uniq = (a: string[]) => [...new Map(a.map((x) => x.trim()).filter(Boolean).map((x) => [x.toLowerCase(), x])).values()];
// A stray quote or bracket from the user would unbalance the whole string.
const term = (s: string) => { const t = s.replace(/["()“”]/g, "").trim(); return /[^\w+#.]/.test(t) ? `"${t}"` : t; };
const any = (a: string[]) => { const u = uniq(a).map(term).filter((t) => t !== '""' && t); return u.length > 1 ? `(${u.join(" OR ")})` : (u[0] ?? ""); };
const skillGroup = (s: string, max: number) => {
  const name = canonical(s);
  if (!name) return any([s]);
  return any([name, ...aliasesOf(name).filter((a) => a.length > 2 && !a.includes(" ") === !name.includes(" "))].slice(0, max));
};
export const expandPlaces = (l: string[]) => uniq(l.flatMap((x) => PLACES[x.trim().toLowerCase()] ?? [x]));

export function titleVariants(title: string): string[] {
  const base = title.replace(/\(.*?\)|[-–,|].*$/g, "").trim();
  const known = TITLES.find(([re]) => re.test(title))?.[1] ?? [];
  return uniq([base, base.replace(SENIORITY, "").replace(/\s+/g, " ").trim(), ...known]).slice(0, 5);
}

export function buildSearches(input: SourcingInput, titles = titleVariants(input.title)): SourcingResult {
  const places = expandPlaces(input.locations);
  const skills = uniq(input.skills);
  const core = skills.slice(0, 3), rest = skills.slice(3, 7);
  const not = uniq(input.exclude);
  const join = (...p: string[]) => p.filter(Boolean).join(" AND ");
  const tail = not.length ? ` NOT ${any(not)}` : "";
  const companies = any(input.companies), colleges = any(input.colleges);
  const li = (q: string) => `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(q)}`;
  const google = (q: string) => `https://www.google.com/search?q=${encodeURIComponent(q)}`;
  const minus = not.map((n) => ` -${term(n)}`).join("");
  const loc = places.length ? list(input.locations) : "";
  const strings: SearchString[] = [];
  const add = (platform: SearchString["platform"], name: string, query: string, hint: string, url: string) =>
    query && !strings.some((s) => s.query === query) && strings.push({ platform, name, query, hint, url });

  const focused = join(any(titles.slice(0, 3)), ...core.map((s) => skillGroup(s, 2)), companies) + tail;
  add("LinkedIn", "Focused", focused, `Start here.${loc ? ` Set the Locations filter to ${loc}.` : ""}`, li(focused));
  const wide = join(any(titles), any(core)) + tail;
  add("LinkedIn", "Wider net", wide, "Use when the focused search returns too few people.", li(wide));
  if (colleges) {
    const c = join(any(titles.slice(0, 3)), colleges, any(core)) + tail;
    add("LinkedIn", "By college", c, "Targets alumni of the colleges you listed.", li(c));
  }

  const resdex = "https://resdex.naukri.com/";
  const strict = join(any(titles.slice(0, 3)), ...core.map((s) => skillGroup(s, 3)), any(rest)) + tail;
  add("Naukri", "Resdex, focused", strict, "Paste in Resdex keywords with Boolean on, then set the filters below.", resdex);
  add("Naukri", "Resdex, wider net", join(any(core.flatMap((s) => [s, ...aliasesOf(canonical(s) ?? "").slice(0, 1)])), any(titles)) + tail, "Drops the nice-to-have skills and accepts any core skill.", resdex);

  const xray = `site:linkedin.com/in ${any(titles.slice(0, 2))} ${core.slice(0, 2).map(term).join(" ")} ${any(places.slice(0, 3))}`.trim() + minus;
  add("Google X-Ray", "LinkedIn profiles", xray, "Finds public LinkedIn profiles outside your network.", google(xray));
  if (input.companies.length) {
    const c = `site:linkedin.com/in ${term(titles[1] ?? titles[0])} ${any(input.companies.slice(0, 4))} ${any(places.slice(0, 2))}`.trim() + minus;
    add("Google X-Ray", "Target companies", c, "Maps people at the companies you listed.", google(c));
  }
  const cv = `(intitle:resume OR inurl:cv) ${term(titles[1] ?? titles[0])} ${core.slice(0, 2).map(term).join(" ")} ${any(places.slice(0, 2))} filetype:pdf -job -jobs`.trim() + minus;
  add("Google X-Ray", "Public resumes", cv, "Finds resumes posted as PDFs on personal sites.", google(cv));

  const langs = skills.map((s) => canonical(s) ?? "").filter((s) => LANGUAGES.includes(s));
  const technical = langs.length || skills.some((s) => /react|node|spring|django|docker|kubernetes|kafka|machine learning|tensorflow|aws|android|flutter/i.test(s));
  if (technical) {
    const city = places[0] ?? "India";
    const lang = langs[0] ? ` language:${langs[0]}` : ` ${term(core[0])}`;
    const gh = `location:${term(city)}${lang} followers:>5 repos:>5`;
    add("GitHub", "Active developers", gh, places.length > 1 ? `Searches ${city}. Repeat with ${list(places.slice(1, 4))}.` : "Lists active public developers.", `https://github.com/search?type=users&q=${encodeURIComponent(gh)}`);
    const gx = `site:github.com ${any(places.slice(0, 2)) || "India"} ${core.slice(0, 2).map(term).join(" ")} "repositories" "followers" -inurl:topics${minus}`;
    add("GitHub", "Google X-Ray", gx, "Finds profile pages by bio and location.", google(gx));
  }
  const filters = [
    { label: "Experience", value: input.max_exp > input.min_exp ? `${input.min_exp}–${input.max_exp} years` : input.min_exp ? `${input.min_exp}+ years` : "Fresher" },
    { label: "Locations", value: places.join(", ") || "Any" },
    { label: "Companies", value: input.companies.join(", ") || "Any" },
    { label: "Colleges", value: input.colleges.join(", ") || "Any" },
    { label: "Active in", value: "Last 30 days" },
  ];
  return { strings, filters, titles, engine: "builtin" };
}
const list = (a: string[]) => a.join(", ");
