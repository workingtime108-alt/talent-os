"use client";
import { Trash2 } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useRef, useState } from "react";
import { CHANNELS, OUTREACH_STAGES, TONES, type Candidate, type Channel, type EngineName, type OutreachStage, type Tone } from "@/lib/types";
import { SendLinks } from "../send";
import { Badge, Button, CandidateSelect, Card, CopyButton, date, dateTime, Empty, EngineTag, Field, Input, PageHeader, RoleSelect, SectionTitle, Segmented, Select, TagInput, Textarea } from "../ui";
import { api, useWorkspace } from "../workspace";

const person = (c?: Candidate) => ({ name: c?.name ?? "", company: c?.current_company ?? "", title: c?.current_title ?? "", email: c?.email ?? "", phone: c?.phone ?? "", skills: c?.analysis?.matched.map((m) => m.skill).slice(0, 6) ?? c?.skills.slice(0, 6) ?? [], highlight: c?.analysis?.highlights[0] ?? "" });

export function OutreachStudio() {
  const { data, role, candidate, create, remove, attempt, toast } = useWorkspace();
  const params = useSearchParams();
  const wanted = params.get("stage") as OutreachStage;
  const start = candidate(params.get("candidate"));
  const [cid, setCid] = useState(start?.id ?? "");
  const [roleId, setRoleId] = useState(start?.role_id ?? "");
  const [f, setF] = useState(() => ({ ...person(start), roleTitle: "", channel: "Email" as Channel, stage: OUTREACH_STAGES.includes(wanted) ? wanted : ("Initial Outreach" as OutreachStage), tone: "Warm" as Tone, note: "" }));
  const [msg, setMsg] = useState<{ subject: string; body: string; engine: EngineName; saved: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const variant = useRef(0);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => { setF((x) => ({ ...x, [k]: v })); if (k !== "note") variant.current = 0; };
  const choose = (id: string) => { const c = candidate(id); setCid(id); setRoleId(c?.role_id ?? ""); setF((x) => ({ ...x, ...person(c) })); setMsg(null); variant.current = 0; };
  const next = data.interviews.find((i) => i.candidate_id === cid && ["Scheduled", "Rescheduled"].includes(i.status) && new Date(i.starts_at) > new Date());
  const useSlot = !!next && (f.stage === "Interview Invite" || f.stage === "Shortlist Update");
  const history = data.outreach.filter((o) => !cid || o.candidate_id === cid);

  async function write() {
    setBusy(true);
    const { email: _email, phone: _phone, ...rest } = f;
    const r = await attempt(() => api<{ subject: string; body: string; engine: EngineName }>("ai/outreach", "POST", { ...rest, candidateId: cid || null, roleId: roleId || null, when: useSlot ? dateTime(next.starts_at) : "", meetingLink: useSlot ? next.meeting_link : "", variant: variant.current++ }));
    setBusy(false);
    if (r) setMsg({ ...r, saved: false });
  }
  const full = msg ? (msg.subject ? `Subject: ${msg.subject}\n\n${msg.body}` : msg.body) : "";
  return (
    <>
      <PageHeader title="Outreach studio" intro="Write messages that mention what the person has really done." />
      {!data.settings.company && <p className="mb-5 rounded-lg bg-amber-soft px-4 py-2.5">Add your company name in <Link href="/settings" className="font-medium underline">Settings</Link> so messages say who is hiring.</p>}
      <div className="grid items-start gap-5 lg:grid-cols-[380px_1fr]">
        <Card><form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void write(); }}>
          <Field label="Candidate"><CandidateSelect value={cid} onChange={choose} any="Enter details myself" /></Field>
          <Field label="Role"><RoleSelect value={roleId} any="Type a role title" onChange={setRoleId} /></Field>
          {!roleId && <Field label="Role title"><Input required value={f.roleTitle} onChange={(e) => set("roleTitle", e.target.value)} /></Field>}
          <div className="grid gap-3 sm:grid-cols-2"><Field label="Channel"><Select value={f.channel} onChange={(e) => set("channel", e.target.value as Channel)} options={CHANNELS} /></Field><Field label="Stage"><Select value={f.stage} onChange={(e) => set("stage", e.target.value as OutreachStage)} options={OUTREACH_STAGES} /></Field></div>
          <div><span className="mb-1 block text-[13px] font-medium">Tone</span><Segmented label="Tone" value={f.tone} options={TONES} onChange={(v) => set("tone", v)} /></div>
          <details open={!cid} className="rounded-lg border border-line px-3 py-2"><summary className="font-medium">What the message can mention</summary>
            <div className="mt-3 space-y-3 pb-1"><Field label="Name"><Input required value={f.name} onChange={(e) => set("name", e.target.value)} /></Field>
              <div className="grid grid-cols-2 gap-3"><Field label="Current title"><Input value={f.title} onChange={(e) => set("title", e.target.value)} /></Field><Field label="Company"><Input value={f.company} onChange={(e) => set("company", e.target.value)} /></Field></div>
              <Field label="Achievement" hint="Start with a verb, such as Led or Built."><Textarea rows={2} value={f.highlight} onChange={(e) => set("highlight", e.target.value)} /></Field>
              <div><span className="mb-1 block text-[13px] font-medium">Skills</span><TagInput label="Skills" value={f.skills} onChange={(v) => set("skills", v)} /></div></div></details>
          <Field label="Anything to add?"><Textarea rows={2} value={f.note} onChange={(e) => set("note", e.target.value)} placeholder="The role is hybrid, three days in office." /></Field>
          {useSlot && <p className="text-[13px] text-muted">Includes the interview on {dateTime(next.starts_at)}.</p>}
          <Button type="submit" busy={busy} className="w-full">Write message</Button></form></Card>
        <div className="min-w-0 space-y-5">
          <Card>{msg ? <>
            <SectionTitle aside={<EngineTag engine={msg.engine} />}>{f.stage} for {f.name.split(" ")[0]}</SectionTitle>
            {f.channel !== "WhatsApp" && <Field label="Subject" className="mb-3"><Input value={msg.subject} onChange={(e) => setMsg({ ...msg, subject: e.target.value, saved: false })} /></Field>}
            <Field label="Message" hint={`${msg.body.length} characters${f.channel === "LinkedIn InMail" && msg.body.length > 1900 ? ". InMail allows 1,900." : ""}`}><Textarea rows={f.channel === "WhatsApp" ? 9 : 16} value={msg.body} onChange={(e) => setMsg({ ...msg, body: e.target.value, saved: false })} /></Field>
            <div className="mt-3 grid gap-3 sm:grid-cols-2"><Field label="Email address"><Input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field><Field label="WhatsApp number"><Input type="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field></div>
            <div className="mt-4 flex flex-wrap gap-2"><CopyButton kind="primary" size="md" text={f.channel === "Email" ? msg.body : full} label="Copy message" />
              <Button kind="plain" disabled={msg.saved} onClick={() => attempt(async () => { await create("outreach", { candidate_id: cid || null, role_id: roleId || null, candidate_name: f.name, role_title: role(roleId)?.title ?? f.roleTitle, channel: f.channel, stage: f.stage, tone: f.tone, subject: msg.subject, body: msg.body }); setMsg({ ...msg, saved: true }); toast("Saved to history"); })}>{msg.saved ? "Saved" : "Save to history"}</Button>
              <SendLinks size="md" email={f.email} phone={f.phone} subject={msg.subject || `${role(roleId)?.title ?? f.roleTitle}`} body={msg.body} />
              <Button kind="ghost" busy={busy} onClick={write}>Try another version</Button></div>
          </> : <Empty title="No message yet" text="Choose a candidate and a stage, then write the message. You can edit it before copying." />}</Card>
          <Card><SectionTitle>{cid ? `Messages to ${candidate(cid)?.name}` : "Message history"}</SectionTitle>
            {history.length ? <ul className="divide-y divide-line">{history.slice(0, 50).map((o) => <li key={o.id} className="py-3"><details><summary className="flex flex-wrap items-center gap-x-3 gap-y-1"><span className="font-medium">{o.candidate_name}</span><span className="text-muted">{o.stage}, {o.role_title}</span><Badge>{o.channel}</Badge><span className="ml-auto text-[13px] text-muted">{date(o.created_at)}</span></summary>{o.subject && <p className="mt-3 font-medium">{o.subject}</p>}<p className="mt-2 whitespace-pre-line">{o.body}</p><div className="mt-3 flex flex-wrap gap-2"><CopyButton text={o.body} /><SendLinks email={candidate(o.candidate_id)?.email ?? ""} phone={candidate(o.candidate_id)?.phone ?? ""} subject={o.subject || o.role_title} body={o.body} /><Button size="sm" kind="ghost" onClick={() => attempt(() => remove("outreach", o.id))}><Trash2 size={14} />Delete</Button></div></details></li>)}</ul> : <Empty title="No saved messages" text="Messages you save appear here, grouped by candidate." />}</Card>
        </div>
      </div>
    </>
  );
}
