"use client";
import { ExternalLink, Trash2 } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { SOURCES, type Role, type SourcingResult } from "@/lib/types";
import { Badge, Button, Card, Confirm, CopyButton, Empty, EngineTag, ExportButtons, Field, Input, PageHeader, RoleSelect, SearchBox, SectionTitle, Select, TagInput, Tabs, Textarea } from "../ui";
import { api, useWorkspace } from "../workspace";

const from = (r?: Role) => ({ title: r?.title ?? "", skills: r?.must_have.slice(0, 8) ?? [], min_exp: r?.min_exp ?? 0, max_exp: r?.max_exp ?? 0, locations: r?.location ? r.location.split(/\s*[,/]\s*/) : [], companies: [] as string[], colleges: [] as string[], exclude: [] as string[] });
const PLATFORMS = ["LinkedIn", "Naukri", "Google X-Ray", "GitHub"] as const;
const LEAD = { name: "", profile_url: "", source: "LinkedIn", current_company: "", current_title: "", ctc: "", notice_period: "", notes: "" };

export function Sourcing() {
  const { data, role, attempt } = useWorkspace();
  const params = useSearchParams();
  const first = role(params.get("role")) ?? data.roles[0];
  const [view, setView] = useState<"search" | "tracker">("search");
  const [roleId, setRoleId] = useState(first?.id ?? "");
  const [f, setF] = useState(() => from(first));
  const [out, setOut] = useState<SourcingResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [platform, setPlatform] = useState<(typeof PLATFORMS)[number]>("LinkedIn");
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  const leads = data.candidates.filter((c) => c.origin === "sourced" && !c.in_pipeline);
  const tags = (k: "skills" | "locations" | "companies" | "colleges" | "exclude", label: string, placeholder: string) => <div><span className="mb-1 block text-[13px] font-medium">{label}</span><TagInput label={label} value={f[k]} onChange={(v) => set(k, v)} placeholder={placeholder} /></div>;
  const tabs = PLATFORMS.map((p) => ({ id: p, label: p, count: out?.strings.filter((s) => s.platform === p).length ?? 0 })).filter((t) => t.count);
  const active = tabs.some((t) => t.id === platform) ? platform : "LinkedIn";
  return (
    <>
      <PageHeader title="Sourcing copilot" intro="Build search strings for each platform and track the people you find." />
      <div className="mb-5"><Tabs value={view} onChange={setView} options={[{ id: "search", label: "Search strings" }, { id: "tracker", label: "Sourced profiles", count: leads.length }]} /></div>
      {view === "tracker" ? <Tracker roleId={roleId} /> : (
        <div className="grid items-start gap-5 lg:grid-cols-[380px_1fr]">
          <Card><form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); setBusy(true); const r = await attempt(() => api<SourcingResult>("ai/sourcing", "POST", f)); setBusy(false); if (r) setOut(r); }}>
            <Field label="Start from a role"><RoleSelect value={roleId} any="Enter details myself" onChange={(id) => { setRoleId(id); setF(from(role(id))); setOut(null); }} /></Field>
            <Field label="Job title"><Input required value={f.title} onChange={(e) => set("title", e.target.value)} /></Field>
            {tags("skills", "Skills, most important first", "Java, Kafka")}
            <div className="grid grid-cols-2 gap-3"><Field label="Minimum years"><Input type="number" min={0} max={50} value={f.min_exp} onChange={(e) => set("min_exp", Number(e.target.value))} /></Field><Field label="Maximum years"><Input type="number" min={0} max={50} value={f.max_exp} onChange={(e) => set("max_exp", Number(e.target.value))} /></Field></div>
            {tags("locations", "Locations", "Delhi NCR, Bengaluru")}{tags("companies", "Target companies", "PhonePe, Flipkart")}{tags("colleges", "Target colleges", "IIT, NIT")}{tags("exclude", "Exclude", "Intern, Freelancer")}
            <Button type="submit" busy={busy} className="w-full">Build search strings</Button></form></Card>
          <Card>{out ? <>
            <SectionTitle aside={<EngineTag engine={out.engine} />}>Search strings</SectionTitle>
            <Tabs value={active} onChange={setPlatform} options={tabs} />
            <ul className="divide-y divide-line">{out.strings.filter((s) => s.platform === active).map((s) => (
              <li key={s.name} className="py-4"><div className="mb-2 flex flex-wrap items-center justify-between gap-2"><div><h3 className="font-semibold">{s.name}</h3><p className="text-[13px] text-muted">{s.hint}</p></div><div className="flex gap-2"><CopyButton text={s.query} /><a href={s.url} target="_blank" rel="noreferrer" className="inline-flex min-h-8 items-center gap-1.5 rounded-lg bg-brand px-2.5 text-[13px] font-medium text-white hover:bg-brand-dark"><ExternalLink size={14} />{s.platform === "Naukri" ? "Open Resdex" : "Search"}</a></div></div>
                <p className="rounded-lg bg-canvas px-3 py-2.5 font-mono text-[13px] leading-relaxed break-words select-all">{s.query}</p></li>))}</ul>
            {(active === "Naukri" || active === "LinkedIn") && <div className="border-t border-line pt-4"><h3 className="mb-2 font-semibold">Filters to set on {active}</h3><dl className="grid gap-x-6 gap-y-1.5 sm:grid-cols-[auto_1fr]">{out.filters.map((x) => <div key={x.label} className="contents"><dt className="text-muted">{x.label}</dt><dd>{x.value}</dd></div>)}</dl></div>}
          </> : <Empty title="Ready when you are" text="Check the details and build search strings for LinkedIn, Naukri, Google and GitHub." />}</Card>
        </div>)}
    </>
  );
}

function Tracker({ roleId: start }: { roleId: string }) {
  const { data, role, create, update, remove, attempt, toast, open } = useWorkspace();
  const [d, setD] = useState(LEAD), [roleId, setRoleId] = useState(start), [busy, setBusy] = useState(false), [q, setQ] = useState("");
  const all = data.candidates.filter((c) => c.origin === "sourced");
  const shown = all.filter((c) => `${c.name} ${c.current_company} ${c.notes} ${role(c.role_id)?.title ?? ""}`.toLowerCase().includes(q.toLowerCase()));
  const text = (k: keyof typeof LEAD, label: string, more = {}) => <Field label={label}><Input value={d[k]} onChange={(e) => setD((x) => ({ ...x, [k]: e.target.value }))} {...more} /></Field>;
  return (
    <div className="space-y-5">
      <Card><SectionTitle>Log a profile</SectionTitle>
        <form onSubmit={async (e) => { e.preventDefault(); setBusy(true); const r = role(roleId); const c = await attempt(() => create("candidates", { ...d, role_id: r?.id ?? null, track: r?.track ?? "lateral", origin: "sourced", in_pipeline: false })); setBusy(false); if (c) { setD({ ...LEAD, source: d.source }); toast(`${c.name} logged`); } }}>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {text("name", "Name", { required: true })}{text("profile_url", "Profile link", { placeholder: "linkedin.com/in/…" })}
            <Field label="Source"><Select value={d.source} onChange={(e) => setD((x) => ({ ...x, source: e.target.value }))} options={SOURCES} /></Field><Field label="Role"><RoleSelect value={roleId} any="No role yet" onChange={setRoleId} /></Field>
            {text("current_title", "Current title")}{text("current_company", "Current company")}{text("ctc", "CTC", { placeholder: "₹24 LPA" })}{text("notice_period", "Notice period", { placeholder: "30 days" })}
          </div>
          <Field label="Notes" className="mt-3"><Textarea rows={2} value={d.notes} onChange={(e) => setD((x) => ({ ...x, notes: e.target.value }))} /></Field>
          <Button type="submit" busy={busy} className="mt-3">Log profile</Button></form></Card>
      <Card><SectionTitle aside={<div className="flex gap-2"><ExportButtons name="sourced profiles" rows={() => shown.map((c) => ({ Name: c.name, Role: role(c.role_id)?.title, Source: c.source, "Current title": c.current_title, "Current company": c.current_company, CTC: c.ctc, "Notice period": c.notice_period, Profile: c.profile_url, Notes: c.notes, "In funnel": c.in_pipeline ? "Yes" : "No" }))} /></div>}>Sourced profiles</SectionTitle>
        <div className="mb-2 flex"><SearchBox value={q} onChange={setQ} placeholder="Search profiles" /></div>
        {shown.length ? <ul className="divide-y divide-line">{shown.map((c) => (
          <li key={c.id} className="flex flex-wrap items-center gap-x-5 gap-y-2 py-3">
            <div className="min-w-0 flex-1 basis-56"><button type="button" onClick={() => open(c.id)} className="font-semibold hover:underline">{c.name}</button>{c.profile_url && <a href={c.profile_url} target="_blank" rel="noreferrer" aria-label={`Open ${c.name}'s profile`} className="ml-2 inline-block align-middle text-muted hover:text-ink"><ExternalLink size={14} /></a>}<p className="text-muted">{[c.current_title, c.current_company].filter(Boolean).join(", ") || "No current role"}</p>{c.notes && <p className="line-clamp-2 text-[13px] text-muted">{c.notes}</p>}</div>
            <div className="basis-44 text-[13px]"><p>{role(c.role_id)?.title ?? "No role yet"}</p><p className="text-muted">{[c.source, c.ctc, c.notice_period && `${c.notice_period} notice`].filter(Boolean).join(", ")}</p></div>
            {c.in_pipeline ? <Badge tint="sky">In funnel: {c.stage}</Badge> : <div className="flex gap-1"><Button size="sm" onClick={async () => { if (await update("candidates", c.id, { in_pipeline: true, stage: "Applied" })) toast(`${c.name} moved to the funnel`); }}>Move to funnel</Button><Confirm title={`Delete ${c.name}?`} text="This removes the profile, its notes and any messages. It cannot be undone." action="Delete profile" onConfirm={() => remove("candidates", c.id)}>{(ask) => <Button size="sm" kind="ghost" aria-label={`Delete ${c.name}`} onClick={ask}><Trash2 size={15} /></Button>}</Confirm></div>}
          </li>))}</ul> : <Empty title={all.length ? "No profiles match" : "No profiles logged yet"} text={all.length ? "Try another search." : "Log people you find so nothing gets lost between searches."} />}
      </Card>
    </div>
  );
}
