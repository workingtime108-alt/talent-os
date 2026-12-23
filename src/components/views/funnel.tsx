"use client";
import { Plus } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { DECISIONS, SOURCES, STAGES, TIERS, type Candidate, type Decision, type Stage, type Track } from "@/lib/types";
import { Badge, Button, Card, cx, Empty, ExportButtons, Input, PageHeader, RoleSelect, Score, SearchBox, SectionTitle, Select, Tabs } from "../ui";
import { useWorkspace } from "../workspace";

const depth = (c: Candidate) => STAGES.indexOf(c.stage);
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "–");
/** People who got at least this far, so later stages are always a subset of earlier ones. */
const reach = (rows: Candidate[]) => STAGES.map((_, i) => rows.filter((c) => depth(c) >= i).length);

function Cell({ value, onSave, label }: { value: string; onSave: (v: string) => void; label: string }) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  return <input aria-label={label} value={v} onChange={(e) => setV(e.target.value)} onBlur={() => v.trim() !== value && onSave(v.trim())} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); if (e.key === "Escape") { setV(value); } }} className="w-full min-w-32 rounded-md border border-transparent bg-transparent px-2 py-1.5 hover:border-line focus:border-brand focus:bg-white focus:outline-none" />;
}
const cellSelect = "!w-auto !border-transparent !bg-transparent !py-1.5 !pl-2 hover:!border-line";

export function Funnel() {
  const { data, role, update, create, attempt, toast, open } = useWorkspace();
  const [track, setTrack] = useState<Track>("lateral");
  const [f, setF] = useState({ role: "", college: "", tier: "", source: "", stage: "", q: "" });
  const [limit, setLimit] = useState(50);
  const [adding, setAdding] = useState(false), [busy, setBusy] = useState(false);
  const blank = { name: "", role_id: "", org: "", source: track === "campus" ? "Campus Drive" : "LinkedIn", stage: "Applied" as Stage };
  const [n, setN] = useState(blank);
  const campus = track === "campus";
  const all = useMemo(() => data.candidates.filter((c) => c.in_pipeline && c.track === track), [data.candidates, track]);
  const base = all.filter((c) => (!f.role || c.role_id === f.role) && (!f.college || c.college === f.college) && (!f.tier || c.college_tier === f.tier) && (!f.source || c.source === f.source));
  const rows = base.filter((c) => (!f.stage || c.stage === f.stage) && `${c.name} ${c.current_company} ${c.college} ${c.email}`.toLowerCase().includes(f.q.toLowerCase())).sort((a, b) => depth(b) - depth(a) || (b.score ?? 0) - (a.score ?? 0));
  const counts = reach(base);
  const offered = counts[4], accepted = counts[5], joined = counts[6];
  const groupKey = (c: Candidate) => (campus ? c.college || "College not set" : (role(c.role_id)?.title ?? "No role"));
  const groups = [...Map.groupBy(base, groupKey)].map(([name, list]) => ({ name, tier: list[0].college_tier, list, counts: reach(list) })).sort((a, b) => b.counts[0] - a.counts[0] || b.counts[4] - a.counts[4]);
  const sources = [...Map.groupBy(base, (c) => c.source || "Not set")].map(([name, list]) => ({ name, n: list.length, hired: list.filter((c) => depth(c) >= 4).length })).sort((a, b) => b.n - a.n);
  const filter = (k: keyof typeof f) => (v: string) => { setF((x) => ({ ...x, [k]: v })); setLimit(50); };
  const switchTrack = (t: Track) => { setTrack(t); setF({ role: "", college: "", tier: "", source: "", stage: "", q: "" }); setAdding(false); setN({ ...blank, source: t === "campus" ? "Campus Drive" : "LinkedIn" }); };
  const kpis = [["In funnel", String(base.length), `${base.filter((c) => c.decision !== "Rejected" && c.stage !== "Joined").length} active`], ["Applied to shortlisted", pct(counts[2], counts[0]), `${counts[2]} people`], ["Shortlisted to offer", pct(offered, counts[2]), `${offered} offers made`], ["Offer acceptance", pct(accepted, offered), `${accepted} accepted`], ["Joined", String(joined), `${pct(joined, counts[0])} of applicants`]];
  const exportRows = () => rows.map((c) => ({ Name: c.name, Role: role(c.role_id)?.title, ...(campus ? { College: c.college, Tier: c.college_tier } : { Company: c.current_company, Title: c.current_title, "Experience (years)": c.experience, "Current CTC": c.ctc, "Expected CTC": c.expected_ctc, "Notice period": c.notice_period }), Source: c.source, Stage: c.stage, Decision: c.decision, Score: c.score, Email: c.email, Phone: c.phone, Notes: c.notes }));
  return (
    <>
      <PageHeader title="Hiring funnel" intro="See where candidates are, where they drop off, and update them in place." />
      <div className="mb-5"><Tabs value={track} onChange={switchTrack} options={[{ id: "lateral", label: "Lateral hiring", count: data.candidates.filter((c) => c.in_pipeline && c.track === "lateral").length }, { id: "campus", label: "Campus hiring", count: data.candidates.filter((c) => c.in_pipeline && c.track === "campus").length }]} /></div>
      <div className="mb-5 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <RoleSelect aria-label="Filter by role" track={track} value={f.role} any="All roles" onChange={filter("role")} />
        {campus && <Select aria-label="Filter by college" value={f.college} onChange={(e) => filter("college")(e.target.value)} options={[{ value: "", label: "All colleges" }, ...[...new Set(all.map((c) => c.college).filter(Boolean))].sort()]} />}
        {campus && <Select aria-label="Filter by tier" value={f.tier} onChange={(e) => filter("tier")(e.target.value)} options={[{ value: "", label: "All tiers" }, ...TIERS]} />}
        <Select aria-label="Filter by source" value={f.source} onChange={(e) => filter("source")(e.target.value)} options={[{ value: "", label: "All sources" }, ...new Set(all.map((c) => c.source).filter(Boolean))]} />
      </div>
      <Card className="mb-5 !p-0"><dl className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 lg:divide-x lg:divide-line">{kpis.map(([k, v, s]) => <div key={k} className="px-5 py-4"><dt className="text-[13px] text-muted">{k}</dt><dd className="text-2xl font-semibold tabular-nums">{v}</dd><dd className="text-[13px] text-muted">{s}</dd></div>)}</dl></Card>
      <div className="mb-5 grid items-start gap-5 lg:grid-cols-[1.35fr_1fr]">
        <Card><SectionTitle>Stage conversion</SectionTitle>
          <ol className="space-y-2.5">{STAGES.map((s, i) => <li key={s}><button type="button" aria-pressed={f.stage === s} onClick={() => filter("stage")(f.stage === s ? "" : s)} title={`Show candidates now at ${s}`} className={cx("grid w-full grid-cols-[84px_1fr_68px] items-center gap-2 sm:grid-cols-[124px_1fr_84px] sm:gap-3 rounded-lg px-2 py-1 text-left hover:bg-soft", f.stage === s && "bg-soft")}><span className="font-medium">{s}</span><span className="h-7 rounded-md bg-soft"><span className="block h-full min-w-1 rounded-md bg-brand transition-[width]" style={{ width: `${counts[0] ? (counts[i] / counts[0]) * 100 : 0}%`, opacity: 1 - i * 0.08 }} /></span><span className="text-right tabular-nums"><strong>{counts[i]}</strong>{i > 0 && <span className="ml-1.5 text-[13px] text-muted">{pct(counts[i], counts[i - 1])}</span>}</span></button></li>)}</ol>
          <p className="mt-3 text-[13px] text-muted">Counts include everyone who reached a stage. The percentage is the share from the stage before.</p></Card>
        <Card><SectionTitle>Sources</SectionTitle>{sources.length ? <table className="w-full text-left"><thead className="text-[13px] text-muted"><tr><th className="pb-2 font-medium">Source</th><th className="w-2/5 pb-2 font-medium">Candidates</th><th className="pb-2 text-right font-medium">Reached offer</th></tr></thead><tbody>{sources.map((s) => <tr key={s.name}><td className="py-1.5">{s.name}</td><td><span className="flex items-center gap-2"><span className="h-3 rounded bg-sky" style={{ width: `${(s.n / sources[0].n) * 70}%` }} /><span className="tabular-nums">{s.n}</span></span></td><td className="text-right tabular-nums">{s.hired} <span className="text-muted">({pct(s.hired, s.n)})</span></td></tr>)}</tbody></table> : <p className="text-muted">No candidates yet.</p>}</Card>
      </div>
      {groups.length > 0 && <Card className="mb-5"><SectionTitle>{campus ? "By college" : "By role"}</SectionTitle><div className="overflow-x-auto"><table className="w-full min-w-[720px] text-left"><thead className="border-b border-line text-[13px] text-muted"><tr><th className="py-2 pr-3 font-medium">{campus ? "College" : "Role"}</th>{STAGES.map((s) => <th key={s} className="px-2 text-right font-medium">{s}</th>)}<th className="pl-3 text-right font-medium">Offer rate</th></tr></thead><tbody className="divide-y divide-line">{groups.map((g) => <tr key={g.name}><td className="py-2 pr-3 font-medium">{g.name} {campus && g.tier && <Badge>{g.tier}</Badge>}</td>{g.counts.map((x, i) => <td key={i} className={cx("px-2 text-right tabular-nums", !x && "text-muted/60")}>{x}</td>)}<td className="pl-3 text-right font-medium tabular-nums">{pct(g.counts[4], g.counts[0])}</td></tr>)}</tbody></table></div></Card>}
      <Card><SectionTitle aside={<div className="flex flex-wrap gap-2"><Button onClick={() => setAdding((a) => !a)}><Plus size={16} />Add candidate</Button><ExportButtons name={`${track} funnel`} rows={exportRows} /></div>}>Candidates</SectionTitle>
        <div className="mb-3 flex flex-wrap items-center gap-2"><SearchBox value={f.q} onChange={filter("q")} placeholder="Search candidates" />{f.stage && <Button kind="plain" size="sm" onClick={() => filter("stage")("")}>At {f.stage}: clear</Button>}</div>
        {adding && <form className="mb-3 grid items-center gap-2 rounded-lg bg-canvas p-3 sm:grid-cols-2 lg:grid-cols-[1.2fr_1.2fr_1.2fr_1fr_1fr_auto]" onSubmit={async (e) => { e.preventDefault(); setBusy(true);
          const made = await attempt(() => create("candidates", { name: n.name, role_id: n.role_id || null, track, source: n.source, stage: n.stage, in_pipeline: true, ...(campus ? { college: n.org } : { current_company: n.org }) })); setBusy(false); if (made) { setN({ ...blank, role_id: n.role_id }); toast(`${made.name} added`); } }}>
          <Input required autoFocus aria-label="Name" placeholder="Name" value={n.name} onChange={(e) => setN({ ...n, name: e.target.value })} /><RoleSelect aria-label="Role" track={track} any="No role" value={n.role_id} onChange={(v) => setN({ ...n, role_id: v })} /><Input aria-label={campus ? "College" : "Company"} placeholder={campus ? "College" : "Company"} value={n.org} onChange={(e) => setN({ ...n, org: e.target.value })} />
          <Select aria-label="Source" value={n.source} onChange={(e) => setN({ ...n, source: e.target.value })} options={SOURCES} /><Select aria-label="Stage" value={n.stage} onChange={(e) => setN({ ...n, stage: e.target.value as Stage })} options={STAGES} /><Button type="submit" busy={busy}>Add</Button></form>}
        {rows.length ? <><div className="overflow-x-auto"><table className="w-full min-w-[900px] text-left"><thead className="border-b border-line text-[13px] text-muted"><tr>{["Name", campus ? "College" : "Company", "Role", "Source", "Stage", "Decision", "Score", ""].map((h, i) => <th key={i} className="px-2 py-2 font-medium">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-line">{rows.slice(0, limit).map((c) => <tr key={c.id} className={cx("hover:bg-canvas", c.decision === "Rejected" && "text-muted")}>
            <td className="font-medium"><Cell label={`Name of ${c.name}`} value={c.name} onSave={(v) => update("candidates", c.id, { name: v })} /></td>
            <td><Cell label={`${campus ? "College" : "Company"} of ${c.name}`} value={campus ? c.college : c.current_company} onSave={(v) => update("candidates", c.id, campus ? { college: v } : { current_company: v })} /></td>
            <td><RoleSelect aria-label={`Role of ${c.name}`} track={track} any="No role" value={c.role_id ?? ""} onChange={(v) => update("candidates", c.id, { role_id: v || null })} className={cx(cellSelect, "max-w-44 truncate")} /></td>
            <td><Select aria-label={`Source of ${c.name}`} className={cellSelect} value={c.source} onChange={(e) => update("candidates", c.id, { source: e.target.value })} options={[...(SOURCES.includes(c.source as never) ? [] : [{ value: c.source, label: c.source || "Not set" }]), ...SOURCES]} /></td>
            <td><Select aria-label={`Stage of ${c.name}`} className={cx(cellSelect, "font-medium")} value={c.stage} onChange={(e) => update("candidates", c.id, { stage: e.target.value as Stage })} options={STAGES} /></td>
            <td><Select aria-label={`Decision for ${c.name}`} className={cx(cellSelect, c.decision === "Rejected" && "!text-rose")} value={c.decision} onChange={(e) => update("candidates", c.id, { decision: e.target.value as Decision })} options={DECISIONS} /></td>
            <td className="px-2"><Score value={c.score} /></td><td className="text-right"><Button size="sm" kind="ghost" onClick={() => open(c.id)} aria-label={`Open ${c.name}`}>Open</Button></td></tr>)}</tbody></table></div>
          {rows.length > limit && <div className="mt-3 text-center"><Button kind="plain" onClick={() => setLimit(limit + 100)}>Show more ({rows.length - limit} left)</Button></div>}</>
          : <Empty title={all.length ? "No one matches these filters" : `No ${campus ? "campus" : "lateral"} candidates yet`} text={all.length ? "Clear a filter to see more people." : "Add a candidate here, or move shortlisted people in from the screener."} />}
      </Card>
    </>
  );
}
