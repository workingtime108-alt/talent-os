"use client";
import { Trash2 } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { evaluate } from "@/lib/engine/interview";
import type { Row } from "@/lib/export";
import { ROUNDS, type InterviewKit, type Recommendation, type Round, type Scorecard } from "@/lib/types";
import { Badge, Button, CandidateSelect, Card, Confirm, CopyButton, cx, date, Dialog, Empty, EngineTag, ExportButtons, Field, Input, PageHeader, RoleSelect, SectionTitle, Select, Tabs, Textarea, type Tint } from "../ui";
import { api, useWorkspace } from "../workspace";

const TINT: Record<Recommendation, Tint> = { "Strong Hire": "green", Hire: "sky", "No Hire": "rose" };
type Ratings = Record<string, { score: number; note: string }>;
const kitText = (k: InterviewKit, title: string) => `${title}\n\n${k.competencies.map((c) => `${c.name} (${c.weight}%)\n${k.questions.filter((q) => q.competency === c.name).map((q) => `• ${q.question}\n  Good answer: ${q.good}`).join("\n")}`).join("\n\n")}`;
const cardRows = (s: Scorecard): Row[] => s.kit.competencies.map((c) => ({ Candidate: s.candidate_name, Role: s.role_title, Round: s.round, Interviewer: s.interviewer, Date: date(s.created_at), Competency: c.name, "Weight %": c.weight, Score: s.ratings[c.name]?.score, "Interviewer note": s.ratings[c.name]?.note, Overall: s.overall, Recommendation: s.recommendation, Summary: s.notes }));

export function Scorecards() {
  const { data, role, candidate, create, attempt, toast } = useWorkspace();
  const params = useSearchParams();
  const start = candidate(params.get("candidate"));
  const [view, setView] = useState<"new" | "saved">("new");
  const [cid, setCid] = useState(start?.id ?? "");
  const [roleId, setRoleId] = useState(start?.role_id ?? role(params.get("role"))?.id ?? data.roles[0]?.id ?? "");
  const [round, setRound] = useState<Round>(role(roleId)?.track === "campus" ? "Campus / Fresher" : "HR Screening");
  const [kit, setKit] = useState<InterviewKit | null>(null);
  const [name, setName] = useState(""), [interviewer, setInterviewer] = useState(data.settings.recruiter), [notes, setNotes] = useState("");
  const [ratings, setRatings] = useState<Ratings>({});
  const [busy, setBusy] = useState(false), [detail, setDetail] = useState<Scorecard | null>(null);
  const r = role(roleId), c = candidate(cid);
  const pickRole = (id: string) => { setRoleId(id); setKit(null); if (role(id)?.track === "campus") setRound("Campus / Fresher"); };
  const result = kit && evaluate(kit.competencies, ratings);
  const rate = (k: string, p: Partial<Ratings[string]>) => setRatings((x) => ({ ...x, [k]: { ...(x[k] ?? { score: 0, note: "" }), ...p } }));
  return (
    <>
      <PageHeader title="Scorecards" intro="Get questions for the role and round, score the interview, and keep the evidence." />
      <div className="mb-5"><Tabs value={view} onChange={setView} options={[{ id: "new", label: "Questions and scoring" }, { id: "saved", label: "Saved evaluations", count: data.scorecards.length }]} /></div>
      {view === "new" ? <div className="space-y-5">
        <Card><form className="grid items-end gap-4 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_auto]" onSubmit={async (e) => { e.preventDefault(); setBusy(true); const k = await attempt(() => api<InterviewKit>("ai/interview-kit", "POST", { roleId, candidateId: cid || null, round })); setBusy(false); if (k) { setKit(k); setRatings({}); setNotes(""); } }}>
          <Field label="Candidate (optional)"><CandidateSelect value={cid} any="No candidate, questions only" onChange={(id) => { setCid(id); setKit(null); const x = candidate(id); if (x?.role_id) pickRole(x.role_id); }} /></Field>
          <Field label="Role"><RoleSelect value={roleId} onChange={pickRole} /></Field>
          <Field label="Round"><Select value={round} onChange={(e) => { setRound(e.target.value as Round); setKit(null); }} options={ROUNDS} /></Field>
          <Button type="submit" busy={busy} disabled={!roleId}>Get questions</Button></form></Card>
        {!kit || !result ? <Card><Empty title="Choose a role and round" text="You get questions with signs of a good answer, a weighted rubric and a scoring form. Pick a candidate to add questions about their resume." /></Card> : (
          <div className="grid items-start gap-5 xl:grid-cols-[1fr_440px]">
            <Card><SectionTitle aside={<div className="flex items-center gap-2"><EngineTag engine={kit.engine} /><CopyButton text={kitText(kit, `${r?.title}, ${round}`)} label="Copy all" /></div>}>Questions</SectionTitle>
              {kit.competencies.map((k) => { const qs = kit.questions.filter((q) => q.competency === k.name); return qs.length ? <div key={k.name} className="border-t border-line py-4 first:border-0 first:pt-0"><h3 className="font-semibold">{k.name} <span className="font-normal text-muted">{k.weight}% of score</span></h3><ol className="mt-2 space-y-4">{qs.map((q, i) => <li key={i}><p className="font-medium">{q.question} {q.why && <Badge tint="amber">{q.why}</Badge>}</p><p className="mt-0.5 text-muted"><span className="font-medium">What good looks like:</span> {q.good}</p></li>)}</ol></div> : null; })}</Card>
            <Card className="xl:sticky xl:top-6"><SectionTitle>Scorecard</SectionTitle>
              <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); if (!result.complete) return toast("Score every competency before saving", true); setBusy(true);
                const s = await attempt(() => create("scorecards", { candidate_id: cid || null, role_id: roleId || null, candidate_name: c?.name ?? name, role_title: r?.title ?? "", round, interviewer, kit, ratings, notes })); setBusy(false);
                if (s) { toast("Evaluation saved"); setRatings({}); setNotes(""); setDetail(s); setView("saved"); } }}>
                <div className="grid grid-cols-2 gap-3">{c ? <div><span className="mb-1 block text-[13px] font-medium">Candidate</span><p className="py-2">{c.name}</p></div> : <Field label="Candidate"><Input required value={name} onChange={(e) => setName(e.target.value)} /></Field>}<Field label="Interviewer"><Input value={interviewer} onChange={(e) => setInterviewer(e.target.value)} /></Field></div>
                {kit.competencies.map((k) => { const v = ratings[k.name]?.score ?? 0; return (
                  <fieldset key={k.name} className="border-t border-line pt-3"><legend className="sr-only">{k.name}</legend><div className="flex justify-between"><span className="font-medium">{k.name}</span><span className="text-muted tabular-nums">{k.weight}%</span></div>
                    <div className="mt-2 grid grid-cols-5 gap-1.5" role="radiogroup" aria-label={`${k.name} score`}>{[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" role="radio" aria-checked={v === n} aria-label={`${n} out of 5`} onClick={() => rate(k.name, { score: n })} className={cx("min-h-10 rounded-lg border font-semibold tabular-nums", v === n ? "border-brand bg-brand text-white" : "border-line hover:bg-soft")}>{n}</button>)}</div>
                    <p className="mt-1.5 min-h-5 text-[13px] text-muted">{v ? (v <= 1 ? k.anchors[1] : v === 2 ? `Between: ${k.anchors[1].toLowerCase()}, and ${k.anchors[3].toLowerCase()}` : v === 3 ? k.anchors[3] : v === 4 ? `Between: ${k.anchors[3].toLowerCase()}, and ${k.anchors[5].toLowerCase()}` : k.anchors[5]) : `1: ${k.anchors[1]}. 5: ${k.anchors[5]}.`}</p>
                    <Input aria-label={`${k.name} note`} placeholder="Evidence from the interview" className="mt-1.5" value={ratings[k.name]?.note ?? ""} onChange={(e) => rate(k.name, { note: e.target.value })} /></fieldset>); })}
                <Field label="Overall notes"><Textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
                <div className="flex items-center justify-between rounded-lg bg-canvas px-4 py-3"><div><p className="text-[13px] text-muted">Weighted score</p><p className="text-xl font-semibold tabular-nums">{result.overall ? `${result.overall.toFixed(2)} / 5` : "Not scored"}</p></div>{result.complete ? <Badge tint={TINT[result.recommendation]}>{result.recommendation}</Badge> : <span className="text-[13px] text-muted">{kit.competencies.filter((k) => !ratings[k.name]?.score).length} left to score</span>}</div>
                <Button type="submit" busy={busy} className="w-full">Save evaluation</Button></form></Card>
          </div>)}
      </div> : <Card><SectionTitle aside={<div className="flex gap-2"><ExportButtons name="scorecards" rows={() => data.scorecards.flatMap(cardRows)} /></div>}>Saved evaluations</SectionTitle>
        {data.scorecards.length ? <ul className="divide-y divide-line">{data.scorecards.map((s) => <li key={s.id}><button type="button" onClick={() => setDetail(s)} className="flex w-full flex-wrap items-center gap-x-4 gap-y-1 rounded-lg px-2 py-3 text-left hover:bg-soft"><span className="min-w-0 flex-1 basis-52"><span className="block font-semibold">{s.candidate_name}</span><span className="block text-muted">{s.round}, {s.role_title}</span></span><span className="text-[13px] text-muted">{[s.interviewer, date(s.created_at)].filter(Boolean).join(", ")}</span><span className="font-semibold tabular-nums">{s.overall.toFixed(2)}</span><Badge tint={TINT[s.recommendation]}>{s.recommendation}</Badge></button></li>)}</ul> : <Empty title="No evaluations yet" text="Score an interview and it appears here." />}</Card>}
      <Dialog side title={detail?.candidate_name ?? ""} open={!!detail} onClose={() => setDetail(null)}>{detail && <Detail s={detail} close={() => setDetail(null)} />}</Dialog>
    </>
  );
}
function Detail({ s, close }: { s: Scorecard; close: () => void }) {
  const { remove, toast } = useWorkspace();
  const text = [`${s.candidate_name}, ${s.role_title}`, `${s.round}${s.interviewer ? `, by ${s.interviewer}` : ""}, ${date(s.created_at)}`, `Recommendation: ${s.recommendation} (${s.overall.toFixed(2)} out of 5)`, "", ...s.kit.competencies.map((c) => `${c.name} (${c.weight}%): ${s.ratings[c.name]?.score ?? "-"}/5${s.ratings[c.name]?.note ? `. ${s.ratings[c.name].note}` : ""}`), "", s.notes].join("\n").trim();
  return (
    <div className="space-y-5"><div className="flex items-center gap-3"><span className="text-3xl font-semibold tabular-nums">{s.overall.toFixed(2)}</span><Badge tint={TINT[s.recommendation]}>{s.recommendation}</Badge></div><p className="text-muted">{s.round}, {s.role_title}. {[s.interviewer, date(s.created_at)].filter(Boolean).join(", ")}</p>
      <table className="w-full text-left"><thead className="text-[13px] text-muted"><tr><th className="py-1 font-medium">Competency</th><th className="font-medium">Weight</th><th className="text-right font-medium">Score</th></tr></thead><tbody className="divide-y divide-line">{s.kit.competencies.map((c) => <tr key={c.name}><td className="py-2 pr-3"><span className="font-medium">{c.name}</span>{s.ratings[c.name]?.note && <span className="block text-muted">{s.ratings[c.name].note}</span>}</td><td className="tabular-nums">{c.weight}%</td><td className="text-right font-semibold tabular-nums">{s.ratings[c.name]?.score}/5</td></tr>)}</tbody></table>
      {s.notes && <div><h3 className="font-semibold">Notes</h3><p className="whitespace-pre-line">{s.notes}</p></div>}
      <div className="flex flex-wrap gap-2"><CopyButton size="md" text={text} label="Copy" /><ExportButtons name={`scorecard ${s.candidate_name}`} rows={() => cardRows(s)} /><Confirm title="Delete this evaluation?" text="The scores and notes will be removed. This cannot be undone." action="Delete evaluation" onConfirm={async () => { await remove("scorecards", s.id); close(); toast("Evaluation deleted"); }}>{(ask) => <Button kind="ghost" onClick={ask}><Trash2 size={15} />Delete</Button>}</Confirm></div></div>
  );
}
