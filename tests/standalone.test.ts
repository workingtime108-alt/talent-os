import assert from "node:assert/strict";
import { test } from "node:test";
import { answer, type CopilotData } from "../src/lib/engine/copilot";
import { icsFile, googleUrl } from "../src/lib/invite";
import { BlockedHostError, checkUrl, isPublicAddress, request } from "../src/lib/outbound";
import { BACKUP_ROWS, copilotInput } from "../src/lib/schemas";
import { checkPassword } from "../src/lib/selfhost";
import { mailtoUrl, phoneDigits, whatsappUrl } from "../src/lib/send";
import type { Candidate, CopilotContext, Role } from "../src/lib/types";

const role = (id: string, title: string, p: Partial<Role> = {}): Role => ({ id, title, level: "", team: "", location: "Pune", track: "lateral", ctc: "", min_exp: 3, max_exp: 8, education: "", overview: "", responsibilities: ["Own delivery"], must_have: ["Java", "Kafka"], good_to_have: [], status: "Open", is_sample: false, created_at: "2026-01-01T00:00:00Z", ...p });
const person = (id: string, name: string, p: Partial<Candidate> = {}): Candidate => ({ id, name, email: `${id}@example.com`, phone: "", role_id: "be", track: "lateral", college: "", college_tier: "", source: "LinkedIn", origin: "manual", in_pipeline: true, stage: "Applied", decision: "New", current_company: "", current_title: "", experience: 5, ctc: "", expected_ctc: "", notice_period: "30 days", location: "Pune", skills: ["Java"], profile_url: "", resume_url: "", notes: "", score: 70, analysis: null, has_file: false, has_text: false, is_sample: false, created_at: "2026-01-01T00:00:00Z", updated_at: "2026-01-01T00:00:00Z", ...p });
const now = new Date("2026-03-04T05:00:00Z"); // Wednesday morning in India
const data: CopilotData = {
  roles: [role("be", "Senior Backend Engineer"), role("ds", "Data Scientist", { must_have: ["Python"] }), role("hr", "HR Business Partner")],
  candidates: [
    person("a", "Ananya Krishnan", { stage: "Interview Rounds", decision: "Shortlisted", score: 91 }), person("m", "Meera Pillai", { stage: "Shortlisted", decision: "Shortlisted", score: 80, notice_period: "60 days" }),
    person("k1", "Karthik Reddy", { role_id: "ds", skills: ["Python"], score: 66 }), person("k2", "Kavya Reddy", { role_id: "ds", decision: "Rejected", score: 95 }), person("h", "Dev Oberoi", { role_id: "hr", stage: "Offered", decision: "Shortlisted", in_pipeline: true, score: 60 }),
  ],
  outreach: [], scorecards: [], settings: { company: "Acme", recruiter: "Sahil" },
  interviews: [{ id: "i1", candidate_id: "a", role_id: "be", round: "HR Screening", starts_at: "2026-03-05T05:30:00Z", duration: 45, interviewer: "Priya", meeting_link: "", resume_link: "", status: "Scheduled", notes: "", is_sample: false, created_at: "2026-01-01T00:00:00Z" }],
};
const ask = (question: string, context: CopilotContext | null = null) => answer(data, { question, context, now, timeZone: "Asia/Kolkata" });
const ids = (q: string) => { const b = ask(q).blocks.find((x) => x.type === "candidates"); return b?.type === "candidates" ? b.ids : []; };
const change = (q: string) => { const b = ask(q).blocks.find((x) => x.type === "change"); return b?.type === "change" ? b.changes : null; };

test("copilot lists candidates from real records and leaves out rejected people", () => {
  assert.deepEqual(ids("top candidates for backend"), ["a", "m"]);
  assert.deepEqual(ids("Java people in Pune with 30 days notice"), ["a", "h"]);
  assert.deepEqual(ids("show candidates for data scientist"), ["k1"]);
  assert.deepEqual(ids("rejected candidates"), ["k2"]);
  assert.deepEqual(ids("show waitlisted candidates").sort(), ["a", "h", "m"]);
  assert.doesNotMatch(JSON.stringify(ask("show waitlisted candidates")), /waitlist/i);
});
test("copilot proposes changes instead of making them, and never for everyone at once", () => {
  assert.deepEqual(change("Move Meera to Interview Rounds"), [{ id: "m", patch: { stage: "Interview Rounds" } }]);
  assert.deepEqual(change("reject Karthik"), [{ id: "k1", patch: { decision: "Rejected" } }]);
  assert.equal(change("reject everyone"), null);
  assert.equal(change("shortlist Ananya"), null, "must not pull someone back to an earlier stage");
  assert.equal(change("who should we reject?"), null, "a question is not a command");
});
test("copilot asks when a name is unclear and says when it is unknown", () => {
  assert.match(ask("Move Reddy to Offered").text, /Which one/);
  assert.match(ask("Draft an email to Priya").text, /could not find/);
  assert.equal(ask("Draft an email to Priya").blocks.length, 0);
});
test("copilot drafts follow the conversation", () => {
  const first = ask("Draft an interview invite for Ananya");
  const d1 = first.blocks[0];
  assert.ok(d1.type === "draft" && d1.spec.channel === "Email" && d1.spec.stage === "Interview Invite" && d1.body.includes("5 Mar"));
  const d2 = ask("make it shorter, on WhatsApp", first.context).blocks[0];
  assert.ok(d2.type === "draft" && d2.spec.candidateId === "a" && d2.spec.channel === "WhatsApp" && d2.spec.tone === "Crisp" && d2.subject === "");
  assert.ok(copilotInput.safeParse({ question: "x", timeZone: "", history: [], context: first.context }).success, "the context an answer returns must be accepted back");
});
test("copilot understands positions in the list it just showed", () => {
  const shown = ask("top candidates for backend").context;
  const to = (q: string) => ask(q, shown).blocks.flatMap((b) => (b.type === "draft" ? [b.spec.candidateId] : b.type === "change" ? b.changes.map((c) => c.id) : []));
  assert.deepEqual(to("Draft an email to the first one"), ["a"]);
  assert.deepEqual(to("reject the second"), ["m"]);
  assert.deepEqual(to("draft an email to the last candidate"), ["m"]);
  assert.deepEqual(to("draft an email to the first two"), ["a", "m"]);
  assert.deepEqual(to("draft an email to the third one"), []);
});
test("copilot answers about dates in the recruiter's time zone", () => {
  const b = ask("What interviews are on tomorrow?").blocks[0];
  assert.ok(b.type === "interviews" && b.ids[0] === "i1");
  assert.match(ask("interviews today").text, /No interviews today/);
});
test("copilot writes job descriptions and searches for roles that do not exist yet", () => {
  const jd = ask("Write a JD for a DevOps Engineer in Pune, 5-8 years, Kubernetes and Terraform").blocks.find((b) => b.type === "jd");
  assert.ok(jd?.type === "jd" && jd.role.title === "DevOps Engineer" && jd.role.min_exp === 5 && jd.role.location === "Pune" && jd.role.must_have.includes("Terraform"));
  const s = ask("Boolean search for a DevOps engineer in Pune with Kubernetes").blocks[0];
  assert.ok(s.type === "searches" && /Kubernetes/.test(s.strings[0].query));
});
test("copilot survives odd questions", () => {
  for (const q of ["?", "((( [[[ \\", "*", "a".repeat(2000), "मुझे उम्मीदवार दिखाओ", "move", "compare", "draft", "brief me", "to to to"]) assert.ok(ask(q).text, q);
  assert.ok(answer({ roles: [], candidates: [], outreach: [], scorecards: [], interviews: [], settings: { company: "", recruiter: "" } }, { question: "what is pending today?", context: null, now, timeZone: "UTC" }).text);
});

test("mail and WhatsApp links carry the full message", () => {
  const url = mailtoUrl("a+b@example.com", "Hi & bye", "Line 1\nLine 2 100%");
  assert.equal(url, "mailto:a%2Bb@example.com?subject=Hi%20%26%20bye&body=Line%201%0D%0ALine%202%20100%25");
  assert.equal(new URL(url).searchParams.get("body"), "Line 1\r\nLine 2 100%");
  for (const [raw, want] of [["98765 43210", "919876543210"], ["098765-43210", "919876543210"], ["+91 98765 43210", "919876543210"], ["0044 20 7946 0958", "442079460958"], ["", ""]]) assert.equal(phoneDigits(raw), want);
  assert.equal(whatsappUrl("9876543210", "Hi\nthere"), "https://wa.me/919876543210?text=Hi%0Athere");
});
test("calendar files are valid and match the Google link", () => {
  const slot = { round: "HR", starts_at: "2026-03-05T05:30:00Z", duration: 45, interviewer: "", meeting_link: "https://meet.example.com/x", resume_link: "", notes: "" };
  const ics = icsFile(slot, "HR interview: A, B; C", `Line 1\nLine 2 ${"é".repeat(120)}`, "id-1");
  assert.match(ics, /DTSTART:20260305T053000Z\r\n/);
  assert.match(ics, /DTEND:20260305T061500Z\r\n/);
  assert.match(ics, /SUMMARY:HR interview: A\\, B\\; C\r\n/);
  assert.ok(ics.split("\r\n").every((l) => Buffer.byteLength(l) <= 75));
  assert.equal(new URL(googleUrl(slot, "T", "D")).searchParams.get("dates"), "20260305T053000Z/20260305T061500Z");
});

test("AI addresses on private networks are refused", async () => {
  for (const ip of ["127.0.0.1", "10.1.2.3", "169.254.169.254", "192.168.1.1", "100.64.0.1", "::1", "::ffff:127.0.0.1", "fd00::1", "fe80::1", "64:ff9b::a00:1"]) assert.equal(isPublicAddress(ip), false, ip);
  for (const ip of ["8.8.8.8", "2606:4700::1111"]) assert.equal(isPublicAddress(ip), true, ip);
  for (const url of ["http://example.com", "https://127.0.0.1/v1", "https://[::1]/v1", "https://2130706433/v1", "https://u:p@example.com"]) assert.throws(() => checkUrl(new URL(url)), BlockedHostError, url);
  await assert.rejects(request("https://localhost:9/v1", { method: "GET", headers: {}, timeout: 3000 }), BlockedHostError);
});
test("a self-hosted copy stays locked without the right password", () => {
  const old = process.env.APP_PASSWORD;
  const auth = (v: string) => new Headers({ authorization: `Basic ${Buffer.from(v).toString("base64")}` });
  try {
    delete process.env.APP_PASSWORD;
    assert.equal(checkPassword(auth("recruiter:"))?.status, 503);
    process.env.APP_PASSWORD = "short";
    assert.equal(checkPassword(auth("recruiter:short"))?.status, 503);
    process.env.APP_PASSWORD = "a-long:pass-phrase";
    assert.equal(checkPassword(new Headers())?.status, 401);
    assert.equal(checkPassword(auth("recruiter:wrong"))?.status, 401);
    assert.equal(checkPassword(auth("someone:a-long:pass-phrase"))?.status, 401);
    assert.equal(checkPassword(auth("recruiter:a-long:pass-phrase")), null);
  } finally { if (old === undefined) delete process.env.APP_PASSWORD; else process.env.APP_PASSWORD = old; }
});
test("a restored row cannot carry a script link or an unknown setting", () => {
  const c = BACKUP_ROWS.candidates.parse({ ...data.candidates[0], profile_url: "javascript:alert(1)", stage: "Waitlisted" });
  assert.equal(c.profile_url, "");
  assert.equal(c.stage, "Shortlisted");
  assert.equal(BACKUP_ROWS.settings.safeParse({ key: "ai", value: "x" }).success, false);
});
