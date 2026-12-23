"use client";
import { CalendarPlus, Download, Printer, Trash2, Video } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { newId } from "@/lib/browser";
import { saveText } from "@/lib/export";
import { googleUrl, icsFile, inviteText } from "@/lib/invite";
import { INTERVIEW_STATUSES, ROUNDS, type Brief, type Interview, type Round } from "@/lib/types";
import { resumeHref } from "../candidate";
import { linkButton } from "../send";
import { Bullets, Button, CandidateSelect, Card, Confirm, CopyButton, cx, dateTime, Empty, EngineTag, Field, Input, PageHeader, RoleSelect, Score, SectionTitle, Select, Tabs, Textarea } from "../ui";
import { api, useWorkspace } from "../workspace";

const TINT: Record<string, string> = { Scheduled: "!text-sky", Rescheduled: "!text-amber", Completed: "!text-brand-dark", "No-show": "!text-rose", Cancelled: "!text-muted" };
const local = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
function tomorrow() { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(11, 0, 0, 0); return local(d); }

export function Interviews() {
  const { data, role, candidate, create, update, remove, attempt, toast, open } = useWorkspace();
  const params = useSearchParams();
  const start = candidate(params.get("candidate"));
  const [view, setView] = useState<"schedule" | "prepare">(start ? "prepare" : "schedule");
  const [filter, setFilter] = useState<"upcoming" | "past">("upcoming");
  const [editing, setEditing] = useState<string | null>(null);
  const link = (id: string) => { const c = candidate(id), h = c ? resumeHref(c) : ""; return h.startsWith("/") ? location.origin + h : h; };
  const blank = () => ({ cid: "", roleId: "", round: "HR Screening" as Round, at: tomorrow(), duration: 45, interviewer: "", meeting_link: "", resume_link: "", notes: "" });
  const [f, setF] = useState(() => (start ? { ...blank(), cid: start.id, roleId: start.role_id ?? "", round: (start.track === "campus" ? "Campus / Fresher" : "HR Screening") as Round, resume_link: link(start.id) } : blank()));
  const [brief, setBrief] = useState<Brief | null>(null), [busy, setBusy] = useState(""), [tab, setTab] = useState<"brief" | "invite">("brief");
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => { setF((x) => ({ ...x, [k]: v })); if (k === "roleId" || k === "round") setBrief(null); };
  const c = candidate(f.cid), r = role(f.roleId);
  const cutoff = Date.now() - 2 * 3_600_000;
  const isUp = (i: Interview) => ["Scheduled", "Rescheduled"].includes(i.status) && new Date(i.starts_at).getTime() > cutoff;
  const up = data.interviews.filter(isUp).sort((a, b) => a.starts_at.localeCompare(b.starts_at)), past = data.interviews.filter((i) => !isUp(i)).sort((a, b) => b.starts_at.localeCompare(a.starts_at));
  const shown = filter === "upcoming" ? up : past;
  const choose = (id: string) => { const x = candidate(id); setBrief(null); setEditing(null); setF((p) => ({ ...(editing ? blank() : p), cid: id, roleId: x?.role_id ?? p.roleId, round: x?.track === "campus" ? "Campus / Fresher" : p.round === "Campus / Fresher" ? "HR Screening" : p.round, resume_link: x ? link(id) : "" })); };
  const makeBrief = async (cid = f.cid, roleId = f.roleId, round = f.round) => { setBusy("brief"); const b = await attempt(() => api<Brief>("ai/brief", "POST", { candidateId: cid, roleId, round })); setBusy(""); if (b) { setBrief(b); setTab("brief"); } };
  const prepare = (i: Interview) => {
    const round = (ROUNDS as readonly string[]).includes(i.round) ? (i.round as Round) : "HR Screening";
    setEditing(i.id); setBrief(null); setView("prepare");
    setF({ cid: i.candidate_id ?? "", roleId: i.role_id ?? "", round, at: local(new Date(i.starts_at)), duration: i.duration, interviewer: i.interviewer, meeting_link: i.meeting_link, resume_link: i.resume_link || link(i.candidate_id ?? ""), notes: i.notes });
    if (i.candidate_id && i.role_id) void makeBrief(i.candidate_id, i.role_id, round);
  };
  const inviteFor = (i: Interview) => { const x = candidate(i.candidate_id); return x ? inviteText(i, x, role(i.role_id), dateTime(i.starts_at), data.settings.company) : null; };
  const saveIcs = (s: Parameters<typeof icsFile>[0], text: { title: string; description: string }, id: string, name: string) => saveText(icsFile(s, text.title, text.description, id), `interview-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.ics`, "text/calendar;charset=utf-8");
  const valid = f.at && !Number.isNaN(new Date(f.at).getTime());
  const slot = { round: f.round, starts_at: valid ? new Date(f.at).toISOString() : new Date().toISOString(), duration: f.duration, interviewer: f.interviewer, meeting_link: f.meeting_link, resume_link: f.resume_link, notes: f.notes };
  const invite = c && valid ? inviteText(slot, c, r, dateTime(slot.starts_at), data.settings.company) : null;
  const briefText = brief && c ? [`INTERVIEWER BRIEF: ${c.name}`, `${r?.title}, ${f.round}`, `Fit score: ${c.score ?? "not scored"}`, "", brief.headline, "", ...brief.facts.map((x) => `${x.label}: ${x.value}`), "", "RESUME HIGHLIGHTS", ...brief.highlights.map((x) => `• ${x}`), "", "FOCUS AREAS", ...brief.focus.map((x) => `• ${x}`), ...(brief.flags.length ? ["", "RED FLAGS TO CHECK", ...brief.flags.map((x) => `• ${x}`)] : []), "", "SUGGESTED QUESTIONS", ...brief.questions.map((x, i) => `${i + 1}. ${x}`), ...(f.resume_link ? ["", `Resume: ${f.resume_link}`] : [])].join("\n") : "";
  return (
    <>
      <PageHeader title="Interview prep" intro="Brief your interviewers, send the invite and keep the schedule in one place."><Button onClick={() => { setEditing(null); setBrief(null); setF(blank()); setView("prepare"); }}><CalendarPlus size={16} />Plan an interview</Button></PageHeader>
      <div className="no-print mb-5"><Tabs value={view} onChange={setView} options={[{ id: "schedule", label: "Schedule", count: up.length }, { id: "prepare", label: "Brief and invite" }]} /></div>
      {view === "schedule" ? <Card>
        <SectionTitle aside={<Select aria-label="Show" className="!w-auto" value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)} options={[{ value: "upcoming", label: `Upcoming (${up.length})` }, { value: "past", label: `Past and closed (${past.length})` }]} />}>{filter === "upcoming" ? "Upcoming interviews" : "Past and closed"}</SectionTitle>
        {shown.length ? <ul className="divide-y divide-line">{shown.map((i) => { const x = candidate(i.candidate_id), text = isUp(i) ? inviteFor(i) : null; return (
          <li key={i.id} className="flex flex-wrap items-center gap-x-5 gap-y-2 py-3.5">
            <div className="basis-52"><p className="font-medium">{dateTime(i.starts_at)}</p><p className="text-[13px] text-muted">{i.duration} minutes{i.interviewer && `, ${i.interviewer}`}</p></div>
            <div className="min-w-0 flex-1 basis-48"><button type="button" onClick={() => x && open(x.id)} className="font-semibold hover:underline">{x?.name ?? "Candidate"}</button><p className="text-muted">{i.round}{role(i.role_id) && `, ${role(i.role_id)!.title}`}</p></div>
            <div className="flex flex-wrap items-center gap-1.5"><Select aria-label={`Status for ${x?.name}`} className={cx("!w-auto !py-1.5 font-medium", TINT[i.status])} value={i.status} onChange={(e) => update("interviews", i.id, { status: e.target.value })} options={INTERVIEW_STATUSES} />
              <Button size="sm" kind="plain" onClick={() => prepare(i)}>Brief and invite</Button>{text && x && <><Button size="sm" kind="plain" title="Download a calendar file for Outlook or Apple Calendar" aria-label={`Download calendar file for ${x.name}`} onClick={() => saveIcs(i, text, i.id, x.name)}><Download size={14} />.ics</Button><a className={linkButton()} href={googleUrl(i, text.title, text.description)} target="_blank" rel="noreferrer" aria-label={`Add ${x.name} to Google Calendar`}>Google Calendar</a></>}{i.meeting_link && <a href={i.meeting_link} target="_blank" rel="noreferrer" aria-label="Join meeting" className="grid size-8 place-items-center rounded-lg border border-line hover:bg-soft"><Video size={15} /></a>}
              <Confirm title="Delete this interview?" text="It will be removed from the schedule. To keep a record, set the status to Cancelled instead." action="Delete interview" onConfirm={() => remove("interviews", i.id)}>{(ask) => <Button size="sm" kind="ghost" onClick={ask} aria-label="Delete interview"><Trash2 size={15} /></Button>}</Confirm></div>
          </li>); })}</ul> : <Empty title={filter === "upcoming" ? "Nothing scheduled" : "No past interviews"} text={filter === "upcoming" ? "Plan an interview to see it here." : "Completed and cancelled interviews appear here."} />}
      </Card> : (
        <div className="grid items-start gap-5 lg:grid-cols-[360px_1fr]">
          <Card className="no-print"><form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); if (!c) return toast("Choose a candidate", true); setBusy("save"); const row = { ...slot, candidate_id: c.id, role_id: f.roleId || null };
            if (editing) { const moved = data.interviews.find((i) => i.id === editing)?.starts_at !== slot.starts_at; if (await update("interviews", editing, { ...row, ...(moved ? { status: "Rescheduled" } : {}) })) toast("Interview updated"); }
            else { const made = await attempt(() => create("interviews", row)); if (made) { setEditing(made.id); setTab("invite"); toast("Added to the schedule"); } } setBusy(""); }}>
            <Field label="Candidate"><CandidateSelect value={f.cid} onChange={choose} /></Field>
            <Field label="Role"><RoleSelect value={f.roleId} any="Choose a role" onChange={(v) => set("roleId", v)} /></Field>
            <Field label="Round"><Select value={f.round} onChange={(e) => set("round", e.target.value as Round)} options={ROUNDS} /></Field>
            <div className="grid grid-cols-[1fr_96px] gap-3"><Field label="Date and time"><Input required type="datetime-local" value={f.at} onChange={(e) => set("at", e.target.value)} /></Field><Field label="Minutes"><Input required type="number" min={10} max={480} step={5} value={f.duration} onChange={(e) => set("duration", Number(e.target.value))} /></Field></div>
            <Field label="Interviewer"><Input value={f.interviewer} onChange={(e) => set("interviewer", e.target.value)} /></Field>
            <Field label="Meeting link"><Input value={f.meeting_link} onChange={(e) => set("meeting_link", e.target.value)} placeholder="meet.google.com/…" /></Field>
            <Field label="Resume link" hint="A TalentOS link opens only for people who can use this app. Paste a Drive link for others."><Input value={f.resume_link} onChange={(e) => set("resume_link", e.target.value)} /></Field>
            <Field label="Notes for the interviewer"><Textarea rows={2} value={f.notes} onChange={(e) => set("notes", e.target.value)} /></Field>
            <div className="flex flex-wrap gap-2"><Button type="submit" busy={busy === "save"}>{editing ? "Update interview" : "Add to schedule"}</Button><Button kind="plain" busy={busy === "brief"} disabled={!c || !r} onClick={() => makeBrief()}>Make brief</Button></div></form></Card>
          <Card><div className="no-print mb-4"><Tabs value={tab} onChange={setTab} options={[{ id: "brief", label: "Interviewer brief" }, { id: "invite", label: "Calendar invite" }]} /></div>
            {tab === "brief" ? (brief && c ? <>
              <div className="no-print mb-4 flex flex-wrap items-center gap-2"><CopyButton text={briefText} label="Copy brief" /><Button size="sm" kind="plain" onClick={() => print()}><Printer size={15} />Print or save as PDF</Button><EngineTag engine={brief.engine} /></div>
              <article className="print-area space-y-4 rounded-lg border border-line p-5">
                <header className="flex items-start justify-between gap-4 border-b border-line pb-3"><div><h2 className="text-xl font-semibold">{c.name}</h2><p className="text-muted">{r?.title}, {f.round}</p></div><div className="text-center"><Score value={c.score} /><p className="mt-0.5 text-xs text-muted">JD fit</p></div></header>
                <p>{brief.headline}</p>
                <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-3">{brief.facts.map((x) => <div key={x.label}><dt className="text-[13px] text-muted">{x.label}</dt><dd className="font-medium">{x.value}</dd></div>)}</dl>
                {brief.highlights.length > 0 && <Part title="Resume highlights" items={brief.highlights} />}<Part title="Focus areas" items={brief.focus} />{brief.flags.length > 0 && <Part title="Red flags to check" items={brief.flags} />}
                <div><h3 className="mb-1 font-semibold">Suggested questions</h3><ol className="list-decimal space-y-1 pl-5 marker:text-muted">{brief.questions.map((x) => <li key={x}>{x}</li>)}</ol></div>
                {f.resume_link && <p className="break-all"><span className="font-semibold">Resume: </span>{/^https?:\/\//i.test(f.resume_link) ? <a href={f.resume_link} target="_blank" rel="noreferrer" className="text-brand underline">{f.resume_link}</a> : f.resume_link}</p>}
              </article></> : <Empty title="No brief yet" text="Choose a candidate and role, then make a one-page brief for the interviewer." />)
            : invite ? <div className="space-y-4"><Copyable label="Title" text={invite.title} /><Copyable label="Description" text={invite.description} />
                <div className="flex flex-wrap gap-2"><a href={googleUrl(slot, invite.title, invite.description)} target="_blank" rel="noreferrer" className="inline-flex min-h-10 items-center rounded-lg bg-brand px-4 font-medium text-white hover:bg-brand-dark">Open in Google Calendar</a><Button kind="plain" onClick={() => saveIcs(slot, invite, editing ?? newId(), c!.name)}><Download size={15} />Download .ics</Button></div></div>
              : <Empty title="No invite yet" text="Choose a candidate and a time to see the invite text." />}
          </Card>
        </div>)}
    </>
  );
}
const Part = ({ title, items }: { title: string; items: string[] }) => <div><h3 className="mb-1 font-semibold">{title}</h3><Bullets items={items} /></div>;
const Copyable = ({ label, text }: { label: string; text: string }) => <div><div className="mb-1.5 flex items-center justify-between"><h3 className="font-semibold">{label}</h3><CopyButton text={text} /></div><p className="rounded-lg bg-canvas px-4 py-3 break-words whitespace-pre-line">{text}</p></div>;
