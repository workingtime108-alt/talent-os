"use client";
import { ChevronDown, FileUp } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useRef, useState } from "react";
import type { Candidate, Decision } from "@/lib/types";
import { AnalysisView } from "../candidate";
import { Badge, Bar, Button, Card, cx, decisionTint, Empty, ExportButtons, Field, PageHeader, RoleSelect, Score, SearchBox, SectionTitle, Segmented, Tabs, Textarea } from "../ui";
import { api, useWorkspace } from "../workspace";

type Job = { file: File; name: string; state: "waiting" | "reading" | "done" | "failed"; note: string };
const MAX_FILES = 100;
const FILTERS = ["All", "New", "Shortlisted", "Hold", "Rejected"] as const;

export function Screener() {
  const { data, role, put, update, attempt, toast, open } = useWorkspace();
  const params = useSearchParams();
  const [roleId, setRoleId] = useState(role(params.get("role"))?.id ?? data.roles[0]?.id ?? "");
  const [tab, setTab] = useState<"upload" | "paste">("upload");
  const [jobs, setJobs] = useState<Job[]>([]);
  const [text, setText] = useState(""), [busy, setBusy] = useState(false), [over, setOver] = useState(false);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("All");
  const [q, setQ] = useState(""), [expanded, setExpanded] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const r = role(roleId);
  const all = data.candidates.filter((c) => c.role_id === roleId && c.score !== null).sort((a, b) => b.score! - a.score!);
  const shown = all.filter((c) => (filter === "All" || c.decision === filter) && `${c.name} ${c.current_company} ${c.college} ${c.skills.join(" ")}`.toLowerCase().includes(q.toLowerCase()));
  const ready = all.filter((c) => c.decision === "Shortlisted" && !c.in_pipeline);

  async function upload(files: File[]) {
    if (!files.length || !roleId || busy) return;
    if (files.length > MAX_FILES) return toast(`Upload up to ${MAX_FILES} resumes at a time`, true);
    setBusy(true);
    setJobs(files.map((f) => ({ file: f, name: f.name, state: "waiting", note: "" })));
    const mark = (i: number, p: Partial<Job>) => setJobs((j) => j.map((x, k) => (k === i ? { ...x, ...p } : x)));
    let next = 0, done = 0;
    const worker = async () => {
      while (next < files.length) {
        const i = next++, f = files[i];
        mark(i, { state: "reading" });
        try {
          if (f.size > 4 * 1024 * 1024) throw new Error("Larger than 4 MB");
          const form = new FormData();
          form.set("file", f); form.set("roleId", roleId);
          const c = await api<Candidate & { updated: boolean }>("screen", "POST", form);
          put(c); done++;
          mark(i, { state: "done", note: `${c.name}, ${c.score}${c.updated ? " (updated)" : ""}` });
        } catch (e) { mark(i, { state: "failed", note: e instanceof Error ? e.message : "Could not be read" }); }
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    setBusy(false);
    toast(`${done} of ${files.length} ${files.length === 1 ? "resume" : "resumes"} screened`, done === 0);
  }
  const finished = jobs.filter((j) => j.state === "done" || j.state === "failed").length, failed = jobs.filter((j) => j.state === "failed");
  const toFunnel = async (list: Candidate[]) => {
    const ok = await Promise.all(list.map((c) => update("candidates", c.id, { in_pipeline: true, stage: c.decision === "Shortlisted" ? "Shortlisted" : "Applied" })));
    const n = ok.filter(Boolean).length;
    if (n) toast(`${n === 1 ? list[0].name : `${n} candidates`} added to the funnel`);
  };
  const rows = () => shown.map((c, i) => ({ Rank: i + 1, Name: c.name, Score: c.score, Verdict: c.analysis?.verdict, Decision: c.decision, ...Object.fromEntries((c.analysis?.breakdown ?? []).map((b) => [b.label, b.score])), "Matched skills": c.analysis?.matched.map((m) => m.skill).join(", "), "Missing skills": c.analysis?.missing.join(", "), Strengths: c.analysis?.strengths.join("; "), Gaps: c.analysis?.gaps.join("; "), "Current title": c.current_title, "Current company": c.current_company, "Experience (years)": c.experience, College: c.college, "Notice period": c.notice_period, "Current CTC": c.ctc, "Expected CTC": c.expected_ctc, Email: c.email, Phone: c.phone }));

  if (!data.roles.length) return <><PageHeader title="Resume screener" intro="Score resumes against a job description." /><Card><Empty title="Add a role first" text="The screener needs a job description to compare resumes with."><a href="/roles" className="font-medium text-brand hover:underline">Build a job description</a></Empty></Card></>;
  return (
    <>
      <PageHeader title="Resume screener" intro="Score resumes against a job description, then shortlist and move people to the funnel." />
      <div className="grid items-start gap-5 lg:grid-cols-[340px_1fr]">
        <Card>
          <Field label="Role"><RoleSelect value={roleId} onChange={(v) => { setRoleId(v); setExpanded(""); }} /></Field>
          {r && <p className="mt-2 text-[13px] text-muted">Must have: {r.must_have.join(", ") || "none listed"}</p>}
          <div className="mt-4"><Tabs value={tab} onChange={setTab} options={[{ id: "upload", label: "Upload files" }, { id: "paste", label: "Paste text" }]} /></div>
          {tab === "upload" ? (
            <div className="mt-4">
              <button type="button" disabled={busy} onClick={() => input.current?.click()} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); void upload([...e.dataTransfer.files]); }}
                className={cx("flex w-full flex-col items-center gap-1 rounded-lg border-2 border-dashed px-4 py-7 text-center", over ? "border-brand bg-brand-soft" : "border-line hover:border-brand/50 hover:bg-soft")}>
                <FileUp size={22} className="text-brand" /><span className="font-medium">{busy ? "Reading resumes…" : "Choose or drop resumes"}</span><span className="text-[13px] text-muted">PDF, DOCX or TXT, up to 4 MB each, {MAX_FILES} at a time</span></button>
              <input ref={input} type="file" multiple accept=".pdf,.docx,.txt" aria-label="Resume files" className="sr-only" tabIndex={-1} onChange={(e) => { void upload([...(e.target.files ?? [])]); e.target.value = ""; }} />
            </div>
          ) : (
            <form className="mt-4 space-y-3" onSubmit={async (e) => { e.preventDefault(); setBusy(true); const c = await attempt(() => api<Candidate>("screen", "POST", { roleId, text })); setBusy(false); if (c) { put(c); setText(""); setFilter("All"); setExpanded(c.id); toast(`${c.name} scored ${c.score}`); } }}>
              <Field label="Resume text"><Textarea required rows={10} value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste the full resume here" /></Field><Button type="submit" busy={busy}>Score resume</Button></form>
          )}
          {jobs.length > 1 && tab === "upload" && <div className="mt-4"><div className="mb-1.5 flex min-h-8 items-center justify-between gap-2"><span role="status" className="font-medium">{finished} of {jobs.length} read{failed.length > 0 && `, ${failed.length} failed`}</span>{!busy && failed.length > 0 && <Button size="sm" kind="plain" onClick={() => upload(failed.map((j) => j.file))}>Retry failed</Button>}</div><Bar value={(finished / jobs.length) * 100} /></div>}
          {jobs.length > 0 && tab === "upload" && <ul className="mt-4 max-h-96 space-y-2 overflow-y-auto">{jobs.map((j, i) => <li key={i} className="flex items-start justify-between gap-3 text-[13px]"><span className="min-w-0 break-words">{j.name}{j.note && <span className={cx("block", j.state === "failed" ? "text-rose" : "text-muted")}>{j.note}</span>}</span><Badge tint={j.state === "done" ? "green" : j.state === "failed" ? "rose" : "gray"}>{{ waiting: "Waiting", reading: "Reading", done: "Done", failed: "Failed" }[j.state]}</Badge></li>)}</ul>}
        </Card>
        <Card>
          <SectionTitle aside={<div className="flex flex-wrap gap-2">{ready.length > 0 && <Button onClick={() => toFunnel(ready)}>Add {ready.length} shortlisted to funnel</Button>}<ExportButtons name={`${r?.title ?? "role"} shortlist`} rows={rows} /></div>}>Ranked candidates</SectionTitle>
          <div className="mb-3 flex flex-wrap gap-2"><Segmented label="Decision" value={filter} options={FILTERS} onChange={setFilter} /><SearchBox value={q} onChange={setQ} placeholder="Search name or skill" /></div>
          {shown.length ? <ol className="divide-y divide-line border-t border-line">{shown.map((c) => {
            const isOpen = expanded === c.id;
            return (
              <li key={c.id} className="py-3">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  <Score value={c.score} />
                  <div className="min-w-0 flex-1 basis-48"><button type="button" onClick={() => open(c.id)} className="font-semibold hover:underline">{c.name}</button><p className="truncate text-muted">{c.track === "campus" ? c.college : [c.current_title, c.current_company].filter(Boolean).join(", ")}</p></div>
                  <div className="flex items-center gap-1" role="group" aria-label={`Decision for ${c.name}`}>{(["Shortlisted", "Hold", "Rejected"] as Decision[]).map((d) => <button key={d} type="button" aria-pressed={c.decision === d} onClick={() => update("candidates", c.id, { decision: c.decision === d ? "New" : d })} className={cx("min-h-8 rounded-lg border px-2.5 text-[13px] font-medium", c.decision === d ? { green: "border-brand bg-brand-soft text-brand-dark", amber: "border-amber bg-amber-soft text-amber", rose: "border-rose bg-rose-soft text-rose", sky: "", gray: "" }[decisionTint[d]] : "border-line text-muted hover:bg-soft")}>{{ Shortlisted: "Shortlist", Hold: "Hold", Rejected: "Reject", New: "" }[d]}</button>)}</div>
                  {c.in_pipeline ? <Badge tint="sky">In funnel</Badge> : <Button size="sm" kind="plain" disabled={c.decision === "Rejected"} onClick={() => toFunnel([c])}>Add to funnel</Button>}
                  <button type="button" onClick={() => setExpanded(isOpen ? "" : c.id)} aria-expanded={isOpen} aria-label={`Score details for ${c.name}`} className="grid size-9 place-items-center rounded-lg text-muted hover:bg-soft"><ChevronDown size={18} className={cx("transition-transform", isOpen && "rotate-180")} /></button>
                </div>
                {!isOpen && c.analysis && <p className="mt-1.5 text-[13px] text-muted">{c.analysis.missing.length ? `Missing ${c.analysis.missing.join(", ")}` : "All must-have skills covered"}</p>}
                {isOpen && c.analysis && <div className="mt-4 rounded-lg bg-canvas p-4"><AnalysisView a={c.analysis} /></div>}
              </li>);
          })}</ol> : <Empty title={all.length ? "No one matches these filters" : "No resumes screened for this role"} text={all.length ? "Change the decision filter or search." : "Upload resumes to see them ranked here."} />}
        </Card>
      </div>
    </>
  );
}
