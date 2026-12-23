"use client";
import { Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { jdText } from "@/lib/jd-text";
import type { JdResult } from "@/lib/engine/jd";
import { ROLE_STATUSES, type EngineName, type Role, type RoleDraft, type Track } from "@/lib/types";
import { Badge, Bullets, Button, Card, Confirm, CopyButton, cx, Empty, EngineTag, expRange, Field, Input, PageHeader, SearchBox, SectionTitle, Segmented, Select, TagInput, Textarea } from "../ui";
import { api, useWorkspace } from "../workspace";

const EMPTY = { title: "", level: "", team: "", location: "", ctc: "", track: "lateral" as Track, notes: "" };
const EXAMPLE = { title: "Senior Data Engineer", level: "Senior", team: "Data Platform", location: "Pune", ctc: "₹30–40 LPA", track: "lateral" as Track, notes: "- needs to own our Spark pipelines end to end\n- strong in Python, SQL and Airflow\n- 5-8 years of experience\n- Kafka is good to have\n- will mentor 2 junior engineers\n- work with analysts to fix data quality issues" };

export function Roles() {
  const { data, remove, toast } = useWorkspace();
  const params = useSearchParams();
  const [mode, setMode] = useState<"view" | "new" | "edit">(params.get("role") || data.roles.length ? "view" : "new");
  const [id, setId] = useState(params.get("role") ?? data.roles[0]?.id ?? "");
  const [q, setQ] = useState("");
  const r = data.roles.find((x) => x.id === id) ?? data.roles[0];
  const shown = data.roles.filter((x) => `${x.title} ${x.team} ${x.location}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <>
      <PageHeader title="Roles & JD builder" intro="Turn rough notes into a clear job description. Every other tool uses the roles saved here."><Button onClick={() => setMode("new")}><Plus size={16} />New role</Button></PageHeader>
      <div className="grid items-start gap-5 lg:grid-cols-[280px_1fr]">
        <Card className={cx("!p-2", mode !== "view" && "max-lg:hidden")}>
          <div className="p-2"><SearchBox value={q} onChange={setQ} placeholder="Search roles" /></div>
          <ul className="max-h-72 overflow-y-auto lg:max-h-[65vh]">{shown.map((x) => <li key={x.id}><button type="button" onClick={() => { setId(x.id); setMode("view"); }} aria-current={mode !== "new" && r?.id === x.id} className={cx("w-full rounded-lg px-3 py-2 text-left", mode !== "new" && r?.id === x.id ? "bg-brand-soft" : "hover:bg-soft")}><span className="block font-medium">{x.title}</span><span className="block text-[13px] text-muted">{[x.track === "campus" ? "Campus" : "Lateral", x.location, x.status !== "Open" && x.status].filter(Boolean).join(", ")}</span></button></li>)}</ul>
          {!shown.length && <p className="px-3 pb-3 text-muted">No roles found.</p>}
        </Card>
        {mode === "new" ? <Builder onDone={(x) => { setId(x); setMode("view"); }} onCancel={data.roles.length ? () => setMode("view") : undefined} />
          : !r ? <Card><Empty title="No roles yet" text="Create your first role to start hiring." /></Card>
          : mode === "edit" ? <Card><SectionTitle>Edit role</SectionTitle><RoleForm key={r.id} start={r} id={r.id} onDone={() => setMode("view")} onCancel={() => setMode("view")} /></Card>
          : <Card>
              <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-xl font-semibold">{r.title}</h2><p className="text-muted">{[r.team, r.location, expRange(r), r.ctc].filter(Boolean).join(" · ")}</p><div className="mt-2 flex gap-1.5"><Badge tint={r.track === "campus" ? "sky" : "green"}>{r.track === "campus" ? "Campus" : "Lateral"}</Badge><Badge>{r.status}</Badge>{r.is_sample && <Badge>Sample</Badge>}</div></div>
                <div className="flex flex-wrap gap-2"><CopyButton text={jdText(r)} label="Copy JD" /><Button kind="plain" size="sm" onClick={() => setMode("edit")}>Edit</Button>
                  <Confirm title={`Delete ${r.title}?`} text="Candidates stay in your workspace but will no longer be linked to a role." action="Delete role" onConfirm={async () => { await remove("roles", r.id); toast("Role deleted"); }}>{(ask) => <Button kind="ghost" size="sm" onClick={ask} aria-label="Delete role"><Trash2 size={15} /></Button>}</Confirm></div></div>
              <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1 border-y border-line py-2.5 font-medium text-brand"><Link className="hover:underline" href={`/screener?role=${r.id}`}>Screen resumes</Link><Link className="hover:underline" href={`/sourcing?role=${r.id}`}>Find candidates</Link><Link className="hover:underline" href={`/scorecards?role=${r.id}`}>Interview questions</Link></div>
              <JdView r={r} />
            </Card>}
      </div>
    </>
  );
}
function JdView({ r }: { r: RoleDraft }) {
  return (
    <div className="mt-5 max-w-3xl space-y-5">
      <div><h3 className="mb-1 font-semibold">Role overview</h3><p className="whitespace-pre-line">{r.overview || "Not written yet."}</p></div>
      <div><h3 className="mb-1 font-semibold">Key responsibilities</h3><Bullets items={r.responsibilities} /></div>
      <div><h3 className="mb-1.5 font-semibold">Must-have skills</h3><div className="flex flex-wrap gap-1.5">{r.must_have.map((s) => <Badge key={s} tint="green">{s}</Badge>)}</div></div>
      {r.good_to_have.length > 0 && <div><h3 className="mb-1.5 font-semibold">Good-to-have skills</h3><div className="flex flex-wrap gap-1.5">{r.good_to_have.map((s) => <Badge key={s} tint="sky">{s}</Badge>)}</div></div>}
      <div><h3 className="mb-1 font-semibold">Compensation, location and education</h3><p>{[r.ctc || "CTC not set", r.location || "Location not set", r.education].filter(Boolean).join(" · ")}</p></div>
    </div>
  );
}
function Builder({ onDone, onCancel }: { onDone: (id: string) => void; onCancel?: () => void }) {
  const { attempt } = useWorkspace();
  const [f, setF] = useState(EMPTY), [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<(JdResult & { engine: EngineName; key: number }) | null>(null);
  const set = (k: keyof typeof EMPTY) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));
  return (
    <div className="space-y-5">
      <Card>
        <SectionTitle aside={<Button kind="ghost" size="sm" onClick={() => setF(EXAMPLE)}>Fill an example</Button>}>Hiring manager intake</SectionTitle>
        <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); setBusy(true); const made = await attempt(() => api<JdResult & { engine: EngineName }>("ai/jd", "POST", f)); setBusy(false); if (made) setDraft({ ...made, key: Date.now() }); }}>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <Field label="Role title"><Input required value={f.title} onChange={set("title")} placeholder="Senior Data Engineer" /></Field>
            <Field label="Level"><Input value={f.level} onChange={set("level")} placeholder="Senior" /></Field>
            <Field label="Team"><Input value={f.team} onChange={set("team")} placeholder="Data Platform" /></Field>
            <Field label="Location"><Input value={f.location} onChange={set("location")} placeholder="Pune" /></Field>
            <Field label="CTC range"><Input value={f.ctc} onChange={set("ctc")} placeholder="₹30–40 LPA" /></Field>
            <div><span className="mb-1 block text-[13px] font-medium">Hiring type</span><Segmented label="Hiring type" value={f.track === "campus" ? "Campus" : "Lateral"} options={["Lateral", "Campus"]} onChange={(v) => setF((x) => ({ ...x, track: v === "Campus" ? "campus" : "lateral" }))} /></div>
          </div>
          <Field label="Rough notes" hint="Bullets, a chat message or call notes all work. Say what is only good to have."><Textarea rows={8} value={f.notes} onChange={set("notes")} placeholder={"- needs to own our Spark pipelines\n- strong in Python and SQL, 5-8 years\n- Kafka is good to have"} /></Field>
          <div className="flex gap-2"><Button type="submit" busy={busy}>Write job description</Button>{onCancel && <Button kind="ghost" onClick={onCancel}>Cancel</Button>}</div>
        </form>
      </Card>
      {draft && <Card><SectionTitle aside={<EngineTag engine={draft.engine} />}>Review and save</SectionTitle>
        {draft.assumptions.length > 0 && <div className="mb-5 rounded-lg bg-amber-soft px-4 py-3"><p className="font-medium text-amber">Check with the hiring manager</p><Bullets className="mt-1" items={draft.assumptions} /></div>}
        <RoleForm key={draft.key} start={draft} onDone={onDone} /></Card>}
    </div>
  );
}
function RoleForm({ start, id, onDone, onCancel }: { start: RoleDraft & Partial<Role>; id?: string; onDone: (id: string) => void; onCancel?: () => void }) {
  const { create, update, attempt, toast } = useWorkspace();
  const [d, setD] = useState({ title: start.title, level: start.level, team: start.team, location: start.location, track: start.track, ctc: start.ctc, min_exp: start.min_exp, max_exp: start.max_exp, education: start.education, overview: start.overview, must_have: start.must_have, good_to_have: start.good_to_have, status: start.status ?? "Open" });
  const [duties, setDuties] = useState(start.responsibilities.join("\n"));
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof typeof d>(k: K, v: (typeof d)[K]) => setD((x) => ({ ...x, [k]: v }));
  const row = { ...d, responsibilities: duties.split("\n").map((x) => x.replace(/^\s*[•*-]\s*/, "").trim()).filter(Boolean) };
  return (
    <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); setBusy(true);
      if (id) { if (await update("roles", id, row)) { toast("Role saved"); onDone(id); } }
      else { const made = await attempt(() => create("roles", row)); if (made) { toast("Role saved. All tools can use it now."); onDone(made.id); } }
      setBusy(false); }}>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <Field label="Role title"><Input required value={d.title} onChange={(e) => set("title", e.target.value)} /></Field>
        <Field label="Level"><Input value={d.level} onChange={(e) => set("level", e.target.value)} /></Field>
        <Field label="Team"><Input value={d.team} onChange={(e) => set("team", e.target.value)} /></Field>
        <Field label="Location"><Input value={d.location} onChange={(e) => set("location", e.target.value)} /></Field>
        <Field label="CTC range"><Input value={d.ctc} onChange={(e) => set("ctc", e.target.value)} /></Field>
        <Field label="Hiring type"><Select value={d.track} onChange={(e) => set("track", e.target.value as Track)} options={[{ value: "lateral", label: "Lateral" }, { value: "campus", label: "Campus" }]} /></Field>
        <Field label="Minimum years"><Input type="number" min={0} max={50} step={0.5} value={d.min_exp} onChange={(e) => set("min_exp", Number(e.target.value))} /></Field>
        <Field label="Maximum years"><Input type="number" min={0} max={50} step={0.5} value={d.max_exp} onChange={(e) => set("max_exp", Number(e.target.value))} /></Field>
        <Field label="Status"><Select value={d.status} onChange={(e) => set("status", e.target.value)} options={ROLE_STATUSES} /></Field>
      </div>
      <Field label="Role overview"><Textarea rows={4} value={d.overview} onChange={(e) => set("overview", e.target.value)} /></Field>
      <Field label="Key responsibilities" hint="One per line"><Textarea rows={7} value={duties} onChange={(e) => setDuties(e.target.value)} /></Field>
      <div><span className="mb-1 block text-[13px] font-medium">Must-have skills</span><TagInput label="Must-have skills" value={d.must_have} onChange={(v) => set("must_have", v)} placeholder="Type a skill and press Enter" /></div>
      <div><span className="mb-1 block text-[13px] font-medium">Good-to-have skills</span><TagInput label="Good-to-have skills" value={d.good_to_have} onChange={(v) => set("good_to_have", v)} placeholder="Type a skill and press Enter" /></div>
      <Field label="Education"><Input value={d.education} onChange={(e) => set("education", e.target.value)} /></Field>
      <div className="flex flex-wrap gap-2"><Button type="submit" busy={busy}>{id ? "Save changes" : "Save to roles"}</Button><CopyButton size="md" text={jdText(row)} label="Copy JD" />{onCancel && <Button kind="ghost" onClick={onCancel}>Cancel</Button>}</div>
    </form>
  );
}
