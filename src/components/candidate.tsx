"use client";
import { ExternalLink, FileText, Sparkles, Trash2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { DECISIONS, SOURCES, STAGES, TIERS, type Analysis, type Candidate } from "@/lib/types";
import { useCopilot } from "./copilot";
import { Badge, Bar, Bullets, Button, Confirm, date, dateTime, decisionTint, Dialog, EngineTag, Field, Input, RoleSelect, Score, scoreTint, Select, TagInput, Tabs, Textarea } from "./ui";
import { api, useWorkspace } from "./workspace";

export function AnalysisView({ a }: { a: Analysis }) {
  return (
    <div className="space-y-5">
      <p>{a.summary}</p>
      <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
        {a.breakdown.filter((b) => b.weight > 0).map((b) => (
          <div key={b.key}><div className="mb-1 flex justify-between gap-2"><span className="font-medium">{b.label} <span className="font-normal text-muted">({b.weight}%)</span></span><span className="font-semibold tabular-nums">{b.score}</span></div><Bar value={b.score} tint={scoreTint(b.score)} /><p className="mt-1 text-xs text-muted">{b.detail}</p></div>
        ))}
      </div>
      <div className="space-y-2">
        {a.matched.length > 0 && <Skills label="Found" >{a.matched.map((m) => <Badge key={m.skill} tint="green" title={m.note}>{m.skill}</Badge>)}</Skills>}
        {a.partial.length > 0 && <Skills label="Related">{a.partial.map((m) => <Badge key={m.skill} tint="amber" title={m.note}>{m.skill} ({m.note.replace("Related: ", "has ")})</Badge>)}</Skills>}
        {a.missing.length > 0 && <Skills label="Missing">{a.missing.map((m) => <Badge key={m} tint="rose">{m}</Badge>)}</Skills>}
        {a.goodMatched.length > 0 && <Skills label="Bonus">{a.goodMatched.map((m) => <Badge key={m} tint="sky">{m}</Badge>)}</Skills>}
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        {a.strengths.length > 0 && <div><h4 className="mb-1 font-semibold">Strengths</h4><Bullets items={a.strengths} /></div>}
        {a.gaps.length > 0 && <div><h4 className="mb-1 font-semibold">Gaps</h4><Bullets items={a.gaps} /></div>}
      </div>
      {a.flags.length > 0 && <div><h4 className="mb-1 font-semibold">Check in the interview</h4><Bullets items={a.flags} /></div>}
      <EngineTag engine={a.engine} />
    </div>
  );
}
const Skills = ({ label, children }: { label: string; children: React.ReactNode }) => <div className="flex gap-3"><span className="w-14 shrink-0 text-muted">{label}</span><div className="flex flex-wrap gap-1.5">{children}</div></div>;

type Draft = Pick<Candidate, "name" | "email" | "phone" | "role_id" | "track" | "college" | "college_tier" | "source" | "stage" | "decision" | "current_company" | "current_title" | "experience" | "ctc" | "expected_ctc" | "notice_period" | "location" | "skills" | "profile_url" | "resume_url" | "notes">;
const KEYS: (keyof Draft)[] = ["name", "email", "phone", "role_id", "track", "college", "college_tier", "source", "stage", "decision", "current_company", "current_title", "experience", "ctc", "expected_ctc", "notice_period", "location", "skills", "profile_url", "resume_url", "notes"];

function EditForm({ c }: { c: Candidate }) {
  const { update, role, toast } = useWorkspace();
  const pick = () => Object.fromEntries(KEYS.map((k) => [k, c[k]])) as Draft;
  const [d, setD] = useState<Draft>(pick);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }));
  const text = (k: "name" | "email" | "phone" | "current_company" | "current_title" | "ctc" | "expected_ctc" | "notice_period" | "location" | "profile_url" | "resume_url" | "college", label: string, type = "text") => <Field label={label}><Input type={type} value={d[k]} onChange={(e) => set(k, e.target.value)} required={k === "name"} /></Field>;
  return (
    <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); setBusy(true); if (await update("candidates", c.id, d)) toast("Saved"); setBusy(false); }}>
      <div className="grid gap-4 sm:grid-cols-2">
        {text("name", "Name")}{text("email", "Email", "email")}{text("phone", "Phone", "tel")}{text("location", "Location")}
        <Field label="Role"><RoleSelect value={d.role_id ?? ""} any="No role" onChange={(id) => setD((x) => ({ ...x, role_id: id || null, track: role(id)?.track ?? x.track }))} /></Field>
        <Field label="Source"><Select value={d.source} onChange={(e) => set("source", e.target.value)} options={[...(SOURCES.includes(d.source as never) ? [] : [d.source]), ...SOURCES]} /></Field>
        {c.in_pipeline && <Field label="Stage"><Select value={d.stage} onChange={(e) => set("stage", e.target.value as Draft["stage"])} options={STAGES} /></Field>}
        <Field label="Decision"><Select value={d.decision} onChange={(e) => set("decision", e.target.value as Draft["decision"])} options={DECISIONS} /></Field>
        {text("college", "College")}
        <Field label="College tier"><Select value={d.college_tier} onChange={(e) => set("college_tier", e.target.value)} options={[{ value: "", label: "Not set" }, ...TIERS]} /></Field>
        {d.track === "lateral" && <>{text("current_title", "Current title")}{text("current_company", "Current company")}
          <Field label="Experience (years)"><Input type="number" min={0} max={60} step={0.1} value={d.experience} onChange={(e) => set("experience", Number(e.target.value))} /></Field>
          {text("notice_period", "Notice period")}{text("ctc", "Current CTC")}{text("expected_ctc", "Expected CTC")}</>}
        {text("profile_url", "Profile link")}{text("resume_url", "Resume link")}
      </div>
      <div><span className="mb-1 block text-[13px] font-medium">Skills</span><TagInput label="Skills" value={d.skills} onChange={(v) => set("skills", v)} placeholder="Type a skill and press Enter" /></div>
      <Field label="Notes"><Textarea rows={4} value={d.notes} onChange={(e) => set("notes", e.target.value)} /></Field>
      <Button type="submit" busy={busy}>Save changes</Button>
    </form>
  );
}

export const resumeHref = (c: Candidate) => c.resume_url || (c.has_file || c.has_text ? `/api/resume/${encodeURIComponent(c.id)}` : "");

export function CandidateDrawer() {
  const { openId, open, candidate, role, data, remove, update, put, attempt, toast } = useWorkspace();
  const { openPanel } = useCopilot();
  const [tab, setTab] = useState<"fit" | "details" | "history">("fit");
  const [busy, setBusy] = useState(false);
  const c = candidate(openId);
  useEffect(() => setTab("fit"), [openId]);
  if (!c) return <Dialog side title="" open={false} onClose={() => open(null)}>{null}</Dialog>;
  const r = role(c.role_id);
  const history = [
    ...data.outreach.filter((o) => o.candidate_id === c.id).map((o) => ({ at: o.created_at, title: `${o.stage} by ${o.channel}`, text: o.subject || o.body.slice(0, 90) })),
    ...data.scorecards.filter((s) => s.candidate_id === c.id).map((s) => ({ at: s.created_at, title: `${s.round} scorecard: ${s.recommendation}`, text: `${s.overall} out of 5${s.interviewer ? `, ${s.interviewer}` : ""}` })),
    ...data.interviews.filter((i) => i.candidate_id === c.id).map((i) => ({ at: i.starts_at, title: `${i.round} interview, ${i.status.toLowerCase()}`, text: dateTime(i.starts_at) })),
    { at: c.created_at, title: "Added to workspace", text: c.source },
  ].sort((a, b) => b.at.localeCompare(a.at));
  const resume = resumeHref(c);
  const link = "inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-line px-2.5 text-[13px] font-medium hover:bg-soft";
  return (
    <Dialog side title={c.name} open onClose={() => open(null)}>
      <p className="text-muted">{[c.current_title, c.current_company].filter(Boolean).join(", ") || c.college || "No current role recorded"}{r && <> · applying for {r.title}</>}</p>
      <div className="mt-3 flex flex-wrap items-center gap-2"><Score value={c.score} /><Badge tint={decisionTint[c.decision]}>{c.decision}</Badge>{c.in_pipeline ? <Badge tint="sky">{c.stage}</Badge> : <Badge>Not in funnel</Badge>}{c.is_sample && <Badge>Sample</Badge>}</div>
      <div className="mt-4 flex flex-wrap gap-2">
        {!c.in_pipeline && <Button size="sm" onClick={async () => { if (await update("candidates", c.id, { in_pipeline: true, stage: c.decision === "Shortlisted" ? "Shortlisted" : "Applied" })) toast(`${c.name} is in the funnel`); }}>Add to funnel</Button>}
        <Link className={link} href={`/outreach?candidate=${c.id}`} onClick={() => open(null)}>Write message</Link>
        <Link className={link} href={`/scorecards?candidate=${c.id}`} onClick={() => open(null)}>Score interview</Link>
        <Link className={link} href={`/interviews?candidate=${c.id}`} onClick={() => open(null)}>Prepare interview</Link>
        <button type="button" className={link} onClick={() => openPanel(c.id)}><Sparkles size={14} />Ask Copilot</button>
        {resume && <a className={link} href={resume} target="_blank" rel="noreferrer"><FileText size={14} />Resume</a>}
        {c.profile_url && <a className={link} href={c.profile_url} target="_blank" rel="noreferrer"><ExternalLink size={14} />Profile</a>}
      </div>
      <div className="mt-4"><Tabs value={tab} onChange={setTab} options={[{ id: "fit", label: "Fit" }, { id: "details", label: "Details" }, { id: "history", label: "History", count: history.length }]} /></div>
      <div className="pt-5">
        {tab === "fit" && (c.analysis ? <><AnalysisView a={c.analysis} />{r && <Button className="mt-4" kind="plain" size="sm" busy={busy} onClick={rescore}>Score again for {r.title}</Button>}</>
          : <div><p className="text-muted">{r ? "Not scored yet. The score uses the resume if there is one, or else the details recorded here." : "Choose a role in Details to get a fit score."}</p>{r && <Button className="mt-3" size="sm" busy={busy} onClick={rescore}>Score for {r.title}</Button>}</div>)}
        {tab === "details" && <><EditForm key={c.id} c={c} /><div className="mt-8 border-t border-line pt-4"><Confirm title={`Delete ${c.name}?`} text="This also deletes their resume, messages, scorecards and interviews. It cannot be undone." action="Delete candidate" onConfirm={async () => { await remove("candidates", c.id); open(null); toast("Candidate deleted"); }}>{(ask) => <Button kind="ghost" size="sm" onClick={ask}><Trash2 size={15} />Delete candidate</Button>}</Confirm></div></>}
        {tab === "history" && <ol className="space-y-4">{history.map((h, i) => <li key={i} className="flex gap-4"><span className="w-24 shrink-0 text-muted">{date(h.at)}</span><span className="min-w-0"><span className="block font-medium">{h.title}</span><span className="block text-muted">{h.text}</span></span></li>)}</ol>}
      </div>
    </Dialog>
  );
  async function rescore() {
    setBusy(true);
    await attempt(async () => put(await api<Candidate>("screen", "POST", { candidateId: c!.id, roleId: r!.id })));
    setBusy(false);
  }
}
