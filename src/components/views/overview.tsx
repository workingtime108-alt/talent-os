"use client";
import Link from "next/link";
import { STAGES } from "@/lib/types";
import { Badge, Card, dateTime, Empty, expRange, PageHeader, Score, SectionTitle } from "../ui";
import { useWorkspace } from "../workspace";

export function Overview() {
  const { data, role, candidate, open } = useWorkspace();
  const pipe = data.candidates.filter((c) => c.in_pipeline);
  const active = pipe.filter((c) => c.decision !== "Rejected" && c.stage !== "Joined");
  const at = (s: string) => active.filter((c) => c.stage === s).length;
  const upcoming = data.interviews.filter((i) => ["Scheduled", "Rescheduled"].includes(i.status) && new Date(i.starts_at).getTime() > Date.now() - 3_600_000).slice(0, 5);
  const review = data.candidates.filter((c) => c.decision === "New" && c.score !== null).sort((a, b) => b.score! - a.score!).slice(0, 5);
  const leads = data.candidates.filter((c) => !c.in_pipeline && c.origin === "sourced");
  const todo = [
    { n: at("Offered"), text: "offers waiting for a decision", href: "/outreach?stage=Offer+Nudge", action: "Write a nudge" },
    { n: at("Shortlisted"), text: "shortlisted with no interview stage yet", href: "/interviews", action: "Schedule interviews" },
    { n: leads.length, text: "sourced profiles to contact", href: "/sourcing", action: "Open tracker" },
  ].filter((t) => t.n);
  const open_ = data.roles.filter((r) => r.status === "Open");
  if (!data.roles.length) return <><PageHeader title="Overview" intro="Start by adding a role. Every tool uses it." /><Card><Empty title="Your workspace is empty" text="Turn a hiring manager's notes into a job description, then screen resumes against it."><Link href="/roles" className="inline-flex min-h-10 items-center rounded-lg bg-brand px-4 font-medium text-white">Build a job description</Link><Link href="/settings" className="inline-flex min-h-10 items-center rounded-lg border border-line px-4 font-medium">Restore sample data</Link></Empty></Card></>;
  return (
    <>
      <PageHeader title="Overview" intro={`${open_.length} open ${open_.length === 1 ? "role" : "roles"} and ${active.length} active ${active.length === 1 ? "candidate" : "candidates"}.`}>
        {data.candidates.some((c) => c.is_sample) && <Badge tint="amber">Includes sample data</Badge>}
      </PageHeader>
      <Card className="mb-5 !p-0">
        <div className="grid grid-cols-2 divide-line max-lg:[&>*]:border-b max-lg:[&>*]:border-line sm:grid-cols-4 lg:grid-cols-7 lg:divide-x">
          {STAGES.map((s) => <Link key={s} href="/funnel" className="px-4 py-3 hover:bg-soft"><span className="block text-2xl font-semibold tabular-nums">{s === "Joined" ? pipe.filter((c) => c.stage === s).length : at(s)}</span><span className="text-[13px] text-muted">{s}</span></Link>)}
        </div>
      </Card>
      <div className="grid gap-5 lg:grid-cols-2">
        <Card><SectionTitle aside={<Link href="/interviews" className="font-medium text-brand hover:underline">See all</Link>}>Upcoming interviews</SectionTitle>
          {upcoming.length ? <ul className="divide-y divide-line">{upcoming.map((i) => { const c = candidate(i.candidate_id); return <li key={i.id} className="flex items-center justify-between gap-3 py-2.5"><div className="min-w-0"><button type="button" onClick={() => c && open(c.id)} className="font-medium hover:underline">{c?.name}</button><p className="truncate text-muted">{i.round}, {role(i.role_id)?.title}</p></div><span className="shrink-0 text-right text-[13px]">{dateTime(i.starts_at)}</span></li>; })}</ul> : <Empty title="No interviews planned" text="Schedule one from Interview prep." />}
        </Card>
        <Card><SectionTitle aside={<Link href="/screener" className="font-medium text-brand hover:underline">Open screener</Link>}>Waiting for your decision</SectionTitle>
          {review.length ? <ul className="divide-y divide-line">{review.map((c) => <li key={c.id} className="flex items-center justify-between gap-3 py-2.5"><div className="min-w-0"><button type="button" onClick={() => open(c.id)} className="font-medium hover:underline">{c.name}</button><p className="truncate text-muted">{role(c.role_id)?.title}</p></div><Score value={c.score} /></li>)}</ul> : <Empty title="All caught up" text="New screened resumes appear here until you decide." />}
        </Card>
        <Card><SectionTitle aside={<Link href="/roles" className="font-medium text-brand hover:underline">Manage roles</Link>}>Open roles</SectionTitle>
          <ul className="divide-y divide-line">{open_.slice(0, 8).map((r) => { const n = active.filter((c) => c.role_id === r.id).length; return <li key={r.id} className="flex items-center justify-between gap-3 py-2.5"><div className="min-w-0"><Link href={`/roles?role=${r.id}`} className="font-medium hover:underline">{r.title}</Link><p className="truncate text-muted">{[r.location, expRange(r)].filter(Boolean).join(", ")}</p></div><span className="shrink-0 text-muted tabular-nums">{n} active</span></li>; })}</ul>
        </Card>
        <Card><SectionTitle>Next steps</SectionTitle>
          {todo.length ? <ul className="divide-y divide-line">{todo.map((t) => <li key={t.text} className="flex items-center justify-between gap-3 py-3"><span><strong className="tabular-nums">{t.n}</strong> {t.text}</span><Link href={t.href} className="shrink-0 font-medium text-brand hover:underline">{t.action}</Link></li>)}</ul> : <Empty title="Nothing pending" text="Offers, shortlists and sourced profiles that need action appear here." />}
        </Card>
      </div>
    </>
  );
}
