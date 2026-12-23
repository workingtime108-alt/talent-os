import assert from "node:assert/strict";
import { test } from "node:test";
import { Document, Packer, Paragraph } from "docx";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { extractText, ExtractError } from "../src/lib/engine/extract";
import { buildKit, evaluate } from "../src/lib/engine/interview";
import { buildJd } from "../src/lib/engine/jd";
import { matchResume } from "../src/lib/engine/match";
import { writeOutreach } from "../src/lib/engine/outreach";
import { parseResume } from "../src/lib/engine/parse";
import { extractSkills, findSkill } from "../src/lib/engine/skills";
import { buildSearches } from "../src/lib/engine/sourcing";
import { ENTITIES } from "../src/lib/schemas";
import { CHANNELS, OUTREACH_STAGES, ROUNDS, TONES } from "../src/lib/types";

const RESUME = `PRIYA RAMESH
Bengaluru | priya.ramesh@example.com | +91 98765 43210 | linkedin.com/in/priya-ramesh-test

Professional Summary
Backend engineer with 6 years of experience in payments.

Work Experience
Senior Software Engineer
Razorpay, Bengaluru
Jan 2021 - Dec 2023
• Built Spring Boot microservices processing 3 million payments a day
• Reduced p95 latency by 40% by tuning PostgreSQL queries
Software Engineer | Infosys
06/2018 - 12/2020
• Developed REST APIs in Java for a banking client

Education
B.Tech in Computer Science, NIT Calicut
2014 - 2018   CGPA: 8.4/10

Technical Skills
Java, Spring Boot, PostgreSQL, RabbitMQ, Docker

Current CTC: 24 LPA   Expected CTC: 32 LPA
Notice Period: 60 days`;

const role = {
  title: "Senior Backend Engineer", track: "lateral" as const, level: "Senior", team: "Payments", location: "Bengaluru", ctc: "₹30–40 LPA", min_exp: 5, max_exp: 9,
  education: "BTech/BE", overview: "Build payments services.", responsibilities: ["Design payment services", "Lead incident reviews"],
  must_have: ["Java", "Spring Boot", "PostgreSQL", "Kafka", "Terraform"], good_to_have: ["Docker", "AWS"],
};

test("parses contact, jobs, pay and education", () => {
  const r = parseResume(RESUME);
  assert.equal(r.name, "Priya Ramesh");
  assert.equal(r.email, "priya.ramesh@example.com");
  assert.equal(r.phone, "+91 98765 43210");
  assert.deepEqual(r.jobs.map((j) => [j.title, j.company]), [["Senior Software Engineer", "Razorpay"], ["Software Engineer", "Infosys"]]);
  assert.equal(r.datedExperience, 5.6);
  assert.match(r.college, /NIT Calicut/);
  assert.equal(r.collegeTier, "Tier 1");
  assert.equal(r.cgpa, "8.4/10");
  assert.equal(r.ctc, "₹24 LPA");
  assert.equal(r.expectedCtc, "₹32 LPA");
  assert.equal(r.notice, "60 days");
  assert.equal(r.location, "Bengaluru");
});

test("scores used, related and missing skills differently", () => {
  const a = matchResume(role, parseResume(RESUME));
  assert.deepEqual(a.matched.map((m) => m.skill), ["Java", "Spring Boot", "PostgreSQL"]);
  assert.deepEqual(a.partial.map((m) => m.skill), ["Kafka"]);
  assert.deepEqual(a.missing, ["Terraform"]);
  assert.ok(a.score >= 65 && a.score < 90, String(a.score));
  const weak = matchResume(role, parseResume("Ravi Kumar\nravi@example.com\nSkills\nPHP, HTML, CSS\nEducation\nB.Com, Delhi University, 2020"));
  assert.ok(weak.score < 35, String(weak.score));
});

test("does not mistake ordinary words or negations for skills", () => {
  assert.deepEqual(extractSkills("I excel at client meetings and react to go to market needs. We express ideas swiftly."), ["Go-to-Market"]);
  assert.deepEqual(extractSkills("Languages: Go, R, C++, JavaScript"), ["Go", "R", "C++", "JavaScript"]);
  assert.equal(findSkill("I have no experience with Kafka.", "Kafka").mentions.length, 0);
  assert.equal(findSkill("JavaScript developer", "Java").mentions.length, 0);
});

test("reads real PDF and DOCX files", async () => {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const page = pdf.addPage([600, 800]);
  RESUME.replace(/•/g, "-").split("\n").forEach((l, i) => page.drawText(l, { x: 40, y: 770 - i * 16, size: 10, font }));
  const fromPdf = await extractText(await pdf.save(), "cv.pdf");
  assert.equal(parseResume(fromPdf.text).jobs[0].company, "Razorpay");
  assert.equal(parseResume(fromPdf.text).name, "Priya Ramesh");
  const doc = new Document({ sections: [{ children: RESUME.split("\n").map((l) => new Paragraph(l)) }] });
  const fromDocx = await extractText(new Uint8Array(await Packer.toBuffer(doc)), "cv.docx");
  assert.equal(parseResume(fromDocx.text).email, "priya.ramesh@example.com");
  assert.equal(parseResume(fromDocx.text).datedExperience, 5.6);
  await assert.rejects(extractText(new Uint8Array([1, 2, 3]), "cv.png"), ExtractError);
  await assert.rejects(extractText(new TextEncoder().encode("%PDF-1.4 broken"), "cv.pdf"), ExtractError);
});

test("search strings are balanced and include locations, companies and exclusions", () => {
  const { strings } = buildSearches({ title: "Senior Backend Engineer", skills: ["Java", "Spring Boot", "Kafka", "AWS"], min_exp: 5, max_exp: 9, locations: ["Delhi NCR"], companies: ["PhonePe", "Razor\"pay"], colleges: ["IIT Delhi"], exclude: ["Intern"] });
  assert.deepEqual([...new Set(strings.map((s) => s.platform))], ["LinkedIn", "Naukri", "Google X-Ray", "GitHub"]);
  for (const { query } of strings) {
    assert.equal((query.match(/\(/g) ?? []).length, (query.match(/\)/g) ?? []).length, query);
    assert.equal((query.match(/"/g) ?? []).length % 2, 0, query);
    assert.doesNotMatch(query, /AND\s*(AND|$|NOT)|\(\)|undefined/);
  }
  assert.match(strings.find((s) => s.name === "LinkedIn profiles")!.query, /Gurgaon/);
  assert.match(strings[0].query, /NOT Intern$/);
});

test("every outreach combination is complete and keeps screening data private", () => {
  for (const channel of CHANNELS) for (const stage of OUTREACH_STAGES) for (const tone of TONES) for (const variant of [0, 1]) for (const rich of [true, false]) {
    const { subject, body } = writeOutreach({
      name: "Priya Ramesh", company: rich ? "Razorpay" : "", title: rich ? "Senior Software Engineer" : "", experience: 5.6, college: "", skills: rich ? ["Java", "Kafka"] : [], highlight: rich ? "Reduced p95 latency by 40% by tuning PostgreSQL queries" : "",
      role: rich ? role : { ...role, team: "", location: "", must_have: [], responsibilities: [], overview: "" }, channel, stage, tone, when: "", meetingLink: "", hiringCompany: rich ? "Acme" : "", recruiter: rich ? "Asha" : "", note: "", variant,
    });
    assert.match(body, /^(Hi|Dear) Priya,/);
    assert.doesNotMatch(body, /undefined|null|\[|\]|  |\.\.|score|LPA/, body);
    assert.equal(subject === "", channel === "WhatsApp");
    if (channel === "WhatsApp") assert.ok(body.length < 700, `${body.length}`);
  }
});

test("interview kits cover every competency and weights add to 100", () => {
  for (const round of ROUNDS) {
    const kit = buildKit(role, round, null);
    assert.equal(kit.competencies.reduce((n, c) => n + c.weight, 0), 100);
    for (const c of kit.competencies) assert.ok(kit.questions.some((q) => q.competency === c.name), `${round}: ${c.name}`);
  }
});

test("one very weak competency blocks a hire", () => {
  const { competencies } = buildKit(role, "Technical / Functional", null);
  const rate = (n: number[]) => Object.fromEntries(competencies.map((c, i) => [c.name, { score: n[i] }]));
  assert.equal(evaluate(competencies, rate([5, 5, 4, 4])).recommendation, "Strong Hire");
  assert.equal(evaluate(competencies, rate([4, 3, 4, 3])).recommendation, "Hire");
  assert.equal(evaluate(competencies, rate([5, 5, 5, 1])).recommendation, "No Hire");
});

test("JD builder separates must-have from good-to-have and keeps the notes' facts", () => {
  const jd = buildJd({ title: "Senior Data Engineer", level: "Senior", team: "Data Platform", location: "", ctc: "", track: "lateral",
    notes: "- needs to own our Spark pipelines end to end\n- strong in python, sql, airflow\n- 5-8 years exp, based in Pune\n- Kafka is good to have\n- will mentor 2 juniors\n- budget 30-40 LPA" });
  assert.deepEqual([jd.min_exp, jd.max_exp], [5, 8]);
  assert.equal(jd.location, "Pune");
  assert.match(jd.ctc, /30-40 LPA/);
  for (const s of ["Python", "SQL", "Airflow", "Spark"]) assert.ok(jd.must_have.includes(s), s);
  assert.ok(jd.good_to_have.includes("Kafka") && !jd.must_have.includes("Kafka"));
  assert.ok(jd.responsibilities.includes("Own our Spark pipelines end to end"));
  assert.ok(jd.responsibilities.includes("Mentor 2 juniors"));
});

test("waitlist is never stored as a stage", () => {
  for (const s of ["Waitlist", "Waitlisted", "wait-listed"]) assert.equal(ENTITIES.candidates.update.parse({ stage: s }).stage, "Shortlisted");
  assert.throws(() => ENTITIES.candidates.update.parse({ profile_url: "javascript:alert(1)" }));
  assert.deepEqual(Object.keys(ENTITIES.candidates.update.parse({ stage: "Offered" })), ["stage"]);
});
