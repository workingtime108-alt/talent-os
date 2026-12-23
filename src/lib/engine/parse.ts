import { extractSkills } from "./skills";

export type Job = { title: string; company: string; start: number; end: number; current: boolean; intern: boolean; bullets: string[] };
export type Resume = {
  name: string; email: string; phone: string; links: string[]; location: string;
  experience: number; statedExperience: number | null; datedExperience: number;
  jobs: Job[]; skills: string[]; degrees: string[]; college: string; collegeTier: string;
  gradYear: number | null; cgpa: string; ctc: string; expectedCtc: string; notice: string;
  highlights: string[]; sections: Record<string, string>; text: string;
};

const HEADINGS: Record<string, RegExp> = {
  summary: /^(?:professional |career |executive |profile )?(?:summary|profile|objective|about(?: me)?)$/i,
  experience: /^(?:professional |work |relevant |industry )?(?:experience|employment(?: history)?|work history|career history|internships?(?: experience)?|experience (?:and|&) internships?)$/i,
  education: /^(?:education(?:al)?(?: qualifications?| background| details)?|academics?|academic (?:details|background|qualifications?|profile)|qualifications?)$/i,
  skills: /^(?:technical |key |core |professional )?(?:skills?(?: set)?|competenc(?:ies|y)|technologies|tools(?: (?:and|&) technologies)?|skills? (?:and|&) tools|areas of expertise|expertise)$/i,
  projects: /^(?:academic |key |personal |major )?projects?$/i,
  other: /^(?:certifications?|certificates|achievements?|awards?(?: (?:and|&) achievements?)?|positions? of responsibility|extra[- ]?curriculars?(?: activities)?|languages|hobbies|interests|publications|declaration|personal details|courses)$/i,
};

const MONTHS = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
const MON = "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const POINT = `(?:(${MON})\\.?[\\s,'’-]*|(\\d{1,2})[/.-])?((?:19|20)\\d{2}|['’]\\d{2})`;
const RANGE = new RegExp(`${POINT}\\s*(?:-|–|—|to|till|until)\\s*(?:${POINT}|(present|current|now|ongoing|till date|to date|date))`, "i");
const TITLE = /\b(engineer|developer|manager|lead|analyst|consultant|executive|architect|scientist|designer|director|head|partner|specialist|associate|intern|officer|recruiter|administrator|coordinator|trainee|representative|president|founder|tester|programmer|accountant|hrbp|sde|swe|owner|advisor|assistant|supervisor|strategist)\b/i;
const CITIES = "Bengaluru|Bangalore|Delhi NCR|New Delhi|Delhi|Gurugram|Gurgaon|Noida|Greater Noida|Ghaziabad|Faridabad|Mumbai|Navi Mumbai|Thane|Pune|Hyderabad|Chennai|Kolkata|Ahmedabad|Jaipur|Chandigarh|Mohali|Kochi|Coimbatore|Indore|Lucknow|Nagpur|Bhubaneswar|Visakhapatnam|Vadodara|Surat|Mysuru|Trivandrum|Remote";
export const CITY = new RegExp(`\\b(${CITIES})\\b`, "i");

const now = () => { const d = new Date(); return d.getFullYear() * 12 + d.getMonth(); };
function month(mon?: string, num?: string, year?: string, end = false): number {
  const y = year!.length === 4 ? +year! : 2000 + +year!.slice(1);
  const m = mon ? MONTHS.indexOf(mon.slice(0, 3).toLowerCase()) : num && +num >= 1 && +num <= 12 ? +num - 1 : end ? 11 : 0;
  return Math.min(y * 12 + m, now());
}

function splitSections(lines: string[]): Record<string, string[]> {
  const out: Record<string, string[]> = { header: [] };
  let current = "header";
  for (const line of lines) {
    const bare = line.replace(/^[^\w]+|[^\w)]+$/g, "").replace(/\s+/g, " ");
    // "Skills: Java, SQL" opens a section and carries content on the same line.
    const [label, ...rest] = bare.split(/:\s*/);
    const key = Object.keys(HEADINGS).find((k) => HEADINGS[k].test(rest.length ? label : bare));
    if (key) {
      current = key;
      out[current] ??= [];
      if (rest.length && rest.join(":")) out[current].push(rest.join(": "));
    } else out[current].push(line);
  }
  return out;
}

const isBullet = (l: string) => /^\s*(?:[•●▪◦‣*·➢✓]|[-–—]\s|\d+[.)]\s)/.test(l);
const clean = (l: string) => l.replace(/^\s*(?:[•●▪◦‣*·➢✓]|[-–—]\s|\d+[.)]\s)\s*/, "").replace(/\s+/g, " ").trim();

function parseJobs(lines: string[]): Job[] {
  const jobs: Job[] = [];
  let open: Job | null = null;
  const used = new Set<number>();
  lines.forEach((line, i) => {
    const m = line.match(RANGE);
    if (!m || (isBullet(line) && !TITLE.test(line))) {
      if (open && !used.has(i) && line.trim()) {
        const text = clean(line);
        if (isBullet(line) || !open.bullets.length || /^[A-Z]/.test(text)) open.bullets.push(text);
        else open.bullets[open.bullets.length - 1] += ` ${text}`;
      }
      return;
    }
    const start = month(m[1], m[2], m[3]);
    const current = !!m[7];
    const end = current ? now() : month(m[4], m[5], m[6], true);
    if (end < start) return;
    const pieces = (s: string) => clean(s.replace(RANGE, " ").replace(/[()[\]]/g, " "))
      .split(/\s*[|•]\s*|\s+[–—-]\s+|,\s+|\s+at\s+|\s+@\s+|\t|\s{3,}/).map((p) => p.trim()).filter((p) => p.length > 1 && !/^\W+$/.test(p));
    let parts = pieces(line);
    const near = (j: number) => {
      const l = lines[j];
      return l && !used.has(j) && !isBullet(l) && !RANGE.test(l) && l.trim().length < 90 && !/[.]$/.test(l.trim()) ? l : null;
    };
    const place = (p: string) => p.replace(CITY, "").replace(/\b(india|karnataka|maharashtra|haryana)\b/gi, "").replace(/\W/g, "") === "";
    const pick = () => {
      const title = parts.find((p) => TITLE.test(p)) ?? "";
      return { title, company: parts.find((p) => p !== title && !place(p)) ?? "" };
    };
    let { title, company } = pick();
    // Layouts vary: the title may be one or two lines above the dates, or just below them.
    const above = near(i - 1), below = near(i + 1);
    const order = !title && !(above && TITLE.test(above)) && below && TITLE.test(below) ? [i + 1, i - 1] : [i - 1, i - 2, i + 1];
    for (const j of order) {
      if (title && company) break;
      const l = near(j);
      if (j === i - 2 && (title || !used.has(i - 1) || !l || !TITLE.test(l))) continue;
      if (!l || (j === i + 1 && title && !/^[A-Z]/.test(l.trim()))) continue;
      if (j === i - 1 && open?.bullets.at(-1) === clean(l)) open.bullets.pop();
      parts = [...parts, ...pieces(l)];
      used.add(j);
      ({ title, company } = pick());
    }
    open = { title, company, start, end, current, intern: /\bintern(ship)?\b/i.test(`${title} ${line}`), bullets: [] };
    jobs.push(open);
  });
  return jobs.sort((a, b) => b.end - a.end || b.start - a.start);
}

export function monthsWorked(jobs: Job[]): number {
  let total = 0, cursor = -Infinity;
  for (const j of jobs.filter((j) => !j.intern).sort((a, b) => a.start - b.start)) {
    const from = Math.max(j.start, cursor);
    if (j.end + 1 > from) total += j.end + 1 - from;
    cursor = Math.max(cursor, j.end + 1);
  }
  return total;
}

const DEGREES: [string, RegExp][] = [
  ["PhD", /\bph\.?\s?d\b|doctorate/i],
  ["MBA", /\bm\.?b\.?a\b|\bpgdm\b|\bpgp\b|post graduate (?:diploma|programme) in management|master of business/i],
  ["MTech", /\bm\.?\s?tech\b|\bm\.e\.|\bmaster of (?:technology|engineering)\b|\bdual degree\b/i],
  ["MS/MSc", /\bm\.?\s?sc\b|\bm\.s\.|\bms in\b|\bmaster of science\b/i],
  ["MCA", /\bm\.?c\.?a\b/i],
  ["CA", /\bchartered accountant\b|\bca (?:final|inter|qualified)\b|\bicai\b/i],
  ["MCom/MA", /\bm\.?\s?com\b|\bmaster of (?:commerce|arts)\b|\bm\.a\.|\bmsw\b/i],
  ["BTech/BE", /\bb\.?\s?tech\b|\bb\.e\b\.?|\bbachelor of (?:technology|engineering)\b|\bbe in\b|\bbe\s*[(,-]/i],
  ["BSc/BCA", /\bb\.?\s?sc\b|\bb\.?c\.?a\b|\bbachelor of (?:science|computer)/i],
  ["BBA/BCom/BA", /\bb\.?b\.?a\b|\bb\.?\s?com\b|\bbachelor of (?:commerce|business|arts)\b|\bb\.a\.|\bbms\b/i],
];
export const degreesIn = (text: string) => DEGREES.filter(([, re]) => re.test(text)).map(([d]) => d);

const TIER1 = /\b(nit|national institute of technology|bits|birla institute of technology and science|iiit|dtu|delhi technological|nsut|netaji subhas|jadavpur|isb|xlri|fms|spjimr|mdi|iift|nmims|ict mumbai|iisc|tiss|srcc|st\.? stephen|coep|vjti|college of engineering,? guindy|sp jain)\b/i;
const TIER2 = /\b(vit|vellore|srm|manipal|thapar|psg|rvce|r\.?v\.? college|bmsce|bms college|pes|ms ramaiah|kiit|amity|symbiosis|imt|great lakes|tapmi|ximb|xim|goa institute|christ|igdtuw|mit wpu|pict|cummins|bit mesra|jamia|upes|nirma|ssn|loyola)\b/i;
export function collegeTier(name: string): string {
  if (/\biit\b|indian institute of technology/i.test(name)) return "IIT";
  if (/\biim\b|indian institute of management/i.test(name)) return "IIM";
  if (TIER1.test(name)) return "Tier 1";
  if (TIER2.test(name)) return "Tier 2";
  return name.trim() ? "Tier 3" : "";
}

function findCollege(text: string): string {
  const parts = text.split(/\n|\||•|;|\s[–—-]\s|,\s/).map((p) => p.replace(RANGE, "").replace(/\(?\b(?:19|20)\d{2}\b\)?/g, "").replace(/^\W+|\W+$/g, "").trim());
  const known = parts.filter((p) => p.length < 90 && ["IIT", "IIM", "Tier 1", "Tier 2"].includes(collegeTier(p)));
  const generic = parts.filter((p) => p.length < 90 && /\b(institute|college|university|school of|academy)\b/i.test(p) && !/\bhigh school|public school|secondary|cbse|icse\b/i.test(p));
  return (known[0] ?? generic[0] ?? "").replace(/^(?:.*\bfrom\s+)/i, "");
}

const money = String.raw`(?:₹|rs\.?|inr)?\s*(\d+(?:\.\d+)?)\s*(lpa|lakhs?(?: per annum| pa)?|l(?:pa)?\b|cr(?:ore)?s?)`;
const pay = (m: RegExpMatchArray | null) => (m ? `₹${m[1]} ${/^cr/i.test(m[2]) ? "Cr" : "LPA"}` : "");
const NOT_NAME = /\b(resume|curriculum|vitae|cv|profile|summary|engineer|developer|manager|email|phone|address|mobile|contact|linkedin|page|objective|street|road|college|institute|university)\b/i;

function findName(lines: string[], email: string, filename: string): string {
  for (const raw of lines.slice(0, 8)) {
    const line = raw.replace(/^(?:name)\s*[:-]\s*/i, "").split(/\s*[|•,]\s*|\s{3,}|\t|\s[–—-]\s/)[0].trim();
    if (/@|\d|https?:|www\./i.test(line) || NOT_NAME.test(line)) continue;
    const words = line.split(/\s+/);
    if (words.length >= 1 && words.length <= 4 && line.length > 2 && words.every((w) => /^[A-Z][A-Za-z.'’-]*$/.test(w)) && (words.length > 1 || lines.indexOf(raw) === 0)) return titleCase(line);
  }
  const file = filename.replace(/\.\w+$/, "").replace(/[_\-.\d]+/g, " ").replace(/\b(resume|cv|updated|final|new|copy|latest)\b/gi, "").replace(/\s+/g, " ").trim();
  if (/^[A-Za-z]+(?: [A-Za-z]+){0,3}$/.test(file)) return titleCase(file);
  const local = email.split("@")[0].replace(/[\d_.-]+/g, " ").trim();
  return local ? titleCase(local) : "Unnamed candidate";
}
const titleCase = (s: string) => s.replace(/\S+/g, (w) => (w === w.toUpperCase() && w.length > 2) || w === w.toLowerCase() ? w[0].toUpperCase() + w.slice(1).toLowerCase() : w);

const IMPACT = /(?:\d[\d,.]*\s*(?:%|x\b|cr\b|crore|lakh|lpa|k\b|m\b|mn|million|\+|users|customers|clients|members|people|hires|ms\b|hours|days)|₹|\$)/i;
const ACTION = /^(led|built|designed|developed|reduced|increased|improved|launched|delivered|owned|drove|created|managed|scaled|automated|achieved|closed|grew|migrated|implemented|hired|won|optimi[sz]ed|cut|established|negotiated|trained|deployed|architected|mentored|introduced|partnered)\b/i;
export function pickHighlights(lines: string[], max = 5): string[] {
  return lines.map(clean).filter((l) => l.length > 25 && l.length < 260 && !/@/.test(l))
    .map((l, i) => ({ l, s: (IMPACT.test(l) ? 3 : 0) + (ACTION.test(l) ? 2 : 0) - i * 0.05 }))
    .filter((x) => x.s >= 1.5).sort((a, b) => b.s - a.s).slice(0, max).map((x) => x.l.replace(/[.;]$/, ""));
}

export function parseResume(input: string, filename = ""): Resume {
  const text = input.replace(/\r/g, "").replace(/\u00a0/g, " ").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  const lines = text.split("\n").map((l) => l.trimEnd()).filter((l) => l.trim());
  const sec = splitSections(lines);
  const email = text.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/)?.[0] ?? "";
  const phone = text.match(/(?:\+?91[\s-]?)?(?<!\d)[6-9]\d{4}[\s-]?\d{5}(?!\d)/)?.[0].trim() ?? "";
  const links = [...text.matchAll(/(?:https?:\/\/)?(?:www\.)?(?:linkedin\.com\/in|github\.com)\/[\w-]+/gi)].map((m) => (/^http/i.test(m[0]) ? m[0] : `https://${m[0]}`));

  const jobs = parseJobs(sec.experience ?? [...(sec.header ?? []), ...(sec.summary ?? [])]);
  const dated = Math.round((monthsWorked(jobs) / 12) * 10) / 10;
  const intro = [...(sec.header ?? []), ...(sec.summary ?? [])].join("\n");
  const statedFrom = (t: string) => {
    const all = [...t.matchAll(/(\d{1,2}(?:\.\d)?)\s*\+?\s*(?:years?|yrs?)\b(?!\s*old)/gi)].map((m) => +m[1]).filter((n) => n <= 45);
    return all.length ? Math.max(...all) : null;
  };
  const labelled = text.match(/total (?:work )?experience\s*[:-]?\s*(\d{1,2}(?:\.\d)?)/i);
  const stated = labelled ? +labelled[1] : statedFrom(intro);
  const experience = dated > 0 ? (stated !== null && Math.abs(stated - dated) <= 1.5 ? stated : dated) : stated ?? 0;

  const eduText = (sec.education ?? []).join("\n") || lines.filter((l) => degreesIn(l).length || /\b(institute|college|university|iit|iim|nit)\b/i.test(l)).join("\n");
  const college = findCollege(eduText);
  const years = [...eduText.matchAll(/\b((?:19|20)\d{2})\b/g)].map((m) => +m[1]);
  const cgpa = eduText.match(/(?:cgpa|gpa|cpi)\s*[:-]?\s*(\d{1,2}(?:\.\d+)?)(?:\s*\/\s*(\d+))?/i) ?? eduText.match(/(\d(?:\.\d+)?)\s*\/\s*(10)\b/);

  const bullets = [...jobs.flatMap((j) => j.bullets), ...(sec.projects ?? []), ...(sec.other ?? []), ...(sec.summary ?? [])];
  const notice = text.match(/notice period\s*[:-]?\s*([^\n|,;]{2,30})/i)?.[1].trim() ?? (/\bimmediate(?:ly)? (?:joiner|available|joining)\b/i.test(text) ? "Immediate" : "");
  return {
    name: findName(lines, email, filename), email, phone, links: [...new Set(links)],
    location: (intro.match(CITY) ?? (sec.experience ?? []).join("\n").match(CITY))?.[1] ?? "",
    experience, statedExperience: stated, datedExperience: dated, jobs,
    skills: extractSkills(text), degrees: degreesIn(eduText || text), college, collegeTier: collegeTier(college),
    gradYear: years.length ? Math.max(...years) : null,
    cgpa: cgpa ? `${cgpa[1]}/${cgpa[2] ?? (+cgpa[1] <= 4 ? "4" : "10")}` : "",
    ctc: pay(text.match(new RegExp(String.raw`(?:current|present)\s*(?:ctc|salary)\s*[:-]?\s*${money}`, "i"))),
    expectedCtc: pay(text.match(new RegExp(String.raw`expected\s*(?:ctc|salary)\s*[:-]?\s*${money}`, "i"))),
    notice, highlights: pickHighlights(bullets),
    sections: Object.fromEntries(Object.entries(sec).map(([k, v]) => [k, v.join("\n")])), text,
  };
}
