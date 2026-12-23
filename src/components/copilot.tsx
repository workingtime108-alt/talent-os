"use client";
import { ArrowUp, CalendarDays, Check, ChevronRight, ExternalLink, RotateCcw, Sparkles } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, Fragment, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { newId } from "@/lib/browser";
import { aboutCandidate, starters } from "@/lib/copilot-starters";
import type { CopilotAnswer, CopilotBlock, CopilotContext } from "@/lib/types";
import { SendLinks } from "./send";
import { Badge, Button, cx, dateTime, decisionTint, Dialog, EngineTag, Input, Score, Textarea, CopyButton } from "./ui";
import { api, useWorkspace } from "./workspace";

type Message = { id: string; role: "user" | "assistant"; text: string; failed?: boolean; settled?: "done" | "skipped"; answer?: CopilotAnswer };
type Copilot = {
  messages: Message[]; busy: boolean; ask: (question: string) => Promise<void>; clear: () => void; patch: (id: string, p: Partial<Message>) => void;
  /** Opens the slide-over. With a candidate, questions such as "draft an email to her" are about that person. */
  openPanel: (about?: string) => void;
};
const Ctx = createContext<Copilot | null>(null);
export const useCopilot = () => { const c = useContext(Ctx); if (!c) throw new Error("useCopilot needs CopilotProvider"); return c; };

const STORE = "talentos-copilot";

export function CopilotProvider({ children }: { children: ReactNode }) {
  const path = usePathname();
  const { open: openCandidate, openId } = useWorkspace();
  const [messages, setMessages] = useState<Message[]>([]);
  const [busy, setBusy] = useState(false), [panel, setPanel] = useState(false);
  const about = useRef<string | null>(null), running = useRef(false), loaded = useRef(false), chat = useRef(0);

  useEffect(() => { try { const saved = JSON.parse(sessionStorage.getItem(STORE) ?? "[]"); if (Array.isArray(saved)) setMessages(saved); } catch { /* Start with an empty chat. */ } loaded.current = true; }, []);
  useEffect(() => { if (loaded.current) try { sessionStorage.setItem(STORE, JSON.stringify(messages.slice(-40))); } catch { /* Storage can be full or blocked. The chat still works. */ } }, [messages]);
  useEffect(() => setPanel(false), [path]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "k") { e.preventDefault(); if (path !== "/copilot") setPanel((p) => !p); else document.getElementById("copilot-question")?.focus(); } };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [path]);

  async function ask(raw: string) {
    const question = raw.trim();
    if (!question || running.current) return;
    running.current = true;
    const turn = chat.current;
    setBusy(true);
    const before = messages.filter((m) => !m.failed);
    const last = before.findLast((m) => m.answer)?.answer?.context ?? null;
    const context: CopilotContext | null = about.current ? { candidateIds: [about.current], roleId: null, intent: "", draft: null } : last;
    setMessages((m) => [...m, { id: newId(), role: "user", text: question }]);
    let next: Message;
    try {
      const answer = await api<CopilotAnswer>("copilot", "POST", { question: question.slice(0, 2000), context, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone, history: before.slice(-6).map((m) => ({ role: m.role, text: m.text.slice(0, 6000) })) });
      next = { id: newId(), role: "assistant", text: answer.text, answer };
      about.current = null;
    } catch (e) { next = { id: newId(), role: "assistant", text: e instanceof Error ? e.message : "Something went wrong. Try again.", failed: true }; }
    if (turn === chat.current) setMessages((m) => [...m, next]);
    running.current = false;
    setBusy(false);
  }
  const value: Copilot = {
    messages, busy, ask, clear: () => { chat.current++; about.current = null; setMessages([]); }, patch: (id, p) => setMessages((m) => m.map((x) => (x.id === id ? { ...x, ...p } : x))),
    openPanel: (id) => { about.current = id ?? null; if (openId) openCandidate(null); setPanel(true); },
  };
  return (
    <Ctx value={value}>
      {children}
      {path !== "/copilot" && <button type="button" onClick={() => value.openPanel()} aria-keyshortcuts="Control+K Meta+K" title="Ask Copilot (Ctrl+K)" className="no-print fixed right-4 bottom-20 z-20 inline-flex min-h-12 items-center gap-2 rounded-full bg-forest px-4 font-medium text-white shadow-lg hover:bg-brand-dark md:right-6 md:bottom-6"><Sparkles size={18} />Ask Copilot</button>}
      <Dialog side fill title="Copilot" open={panel} onClose={() => setPanel(false)}><Chat about={about.current} inPanel /></Dialog>
    </Ctx>
  );
}

export function Chat({ about, inPanel }: { about?: string | null; inPanel?: boolean }) {
  const { messages, busy, ask, clear } = useCopilot();
  const { data, candidate } = useWorkspace();
  const [text, setText] = useState("");
  const end = useRef<HTMLDivElement>(null), field = useRef<HTMLTextAreaElement>(null);
  const person = candidate(about);
  const last = messages.at(-1);
  const chips = person ? aboutCandidate(person.name) : last?.answer?.suggestions.length ? last.answer.suggestions : messages.length ? starters(data).slice(0, 3) : [];
  useEffect(() => { field.current?.focus({ preventScroll: true }); }, []);
  useEffect(() => { if (messages.length || busy) end.current?.scrollIntoView({ block: "end", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); }, [messages.length, busy]);
  const send = (q: string) => { setText(""); void ask(q); field.current?.focus({ preventScroll: true }); };
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5 md:px-5" role="log" aria-label="Conversation" aria-live="polite" tabIndex={0}>
        {!messages.length && <div className={cx("mx-auto max-w-2xl", !inPanel && "pt-6 md:pt-12")}>
          <h2 className="text-xl font-semibold">{person ? `Ask about ${person.name}` : "What do you need?"}</h2>
          <p className="mt-1 text-muted">I read your roles, candidates, funnel, scorecards and interviews as they are now.{data.engine.live ? ` Answers are written by ${data.engine.model}, using that data.` : ""}</p>
          {!person && <ul className="mt-5 divide-y divide-line rounded-xl border border-line bg-white">{starters(data).map((s) => <li key={s}><button type="button" disabled={busy} onClick={() => send(s)} className="flex min-h-11 w-full items-center justify-between gap-3 px-4 py-2 text-left font-medium first:rounded-t-xl hover:bg-soft">{s}<ChevronRight size={16} className="shrink-0 text-muted" /></button></li>)}</ul>}
        </div>}
        <ol className="mx-auto max-w-2xl space-y-5">
          {messages.map((m) => <li key={m.id} className={m.role === "user" ? "flex justify-end" : ""}>
            {m.role === "user" ? <p className="max-w-[85%] rounded-2xl rounded-br-md bg-brand px-4 py-2.5 break-words whitespace-pre-wrap text-white">{m.text}</p>
              : <div className="space-y-3"><div className={cx("break-words", m.failed && "text-rose")}><Rich text={m.text} /></div>{m.answer?.blocks.map((b, i) => <Block key={i} b={b} m={m} index={i} />)}{m.answer?.engine === "llm" && <EngineTag engine="llm" />}</div>}
          </li>)}
          {busy && <li role="status" className="text-muted">{data.engine.live ? "Writing an answer…" : "Checking the workspace…"}</li>}
        </ol>
        <div ref={end} />
      </div>
      <div className="no-print border-t border-line bg-white px-4 pt-3 pb-4 md:px-5"><div className="mx-auto max-w-2xl">
        {chips.length > 0 && !busy && <div className="mb-3 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:thin]">{chips.map((s) => <button key={s} type="button" onClick={() => send(s)} className="min-h-8 shrink-0 rounded-full border border-line px-3 text-[13px] font-medium whitespace-nowrap hover:bg-soft">{s}</button>)}</div>}
        <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); if (!busy) send(text); }}>
          <Textarea ref={field} id="copilot-question" aria-label="Ask Copilot" rows={1} maxLength={2000} value={text} placeholder="Ask, or say what to do" onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); if (text.trim() && !busy) send(text); } }} className="max-h-40 min-h-11 [field-sizing:content] !resize-none !py-2.5" />
          <Button type="submit" aria-label="Send" disabled={!text.trim() || busy} className="!min-h-11 !px-3"><ArrowUp size={18} /></Button>
          {messages.length > 0 && <Button kind="ghost" aria-label="New conversation" title="New conversation" onClick={() => { clear(); field.current?.focus(); }} className="!min-h-11 !px-3"><RotateCcw size={17} /></Button>}
        </form></div></div>
    </div>
  );
}

/** Bold and bullets only. Everything stays text, so a reply can never add markup or links. */
function Rich({ text }: { text: string }) {
  const bold = (s: string) => s.split(/\*\*(.+?)\*\*/g).map((p, i) => (i % 2 ? <strong key={i}>{p}</strong> : <Fragment key={i}>{p}</Fragment>));
  const groups: { list: boolean; lines: string[] }[] = [];
  for (const line of text.split("\n")) {
    const item = /^\s*[-•*]\s+/.test(line), body = line.replace(/^\s*[-•*]\s+/, "").replace(/^#+\s*/, "");
    if (!body.trim()) continue;
    if (item && groups.at(-1)?.list) groups.at(-1)!.lines.push(body);
    else groups.push({ list: item, lines: [body] });
  }
  return <div className="space-y-2">{groups.map((g, i) => (g.list ? <ul key={i} className="list-disc space-y-1 pl-5 marker:text-muted">{g.lines.map((l, k) => <li key={k}>{bold(l)}</li>)}</ul> : <p key={i}>{bold(g.lines[0])}</p>))}</div>;
}

const box = "overflow-hidden rounded-xl border border-line bg-white";
function Block({ b, m, index }: { b: CopilotBlock; m: Message; index: number }) {
  const { candidate, role, data, open } = useWorkspace();
  switch (b.type) {
    case "candidates": return <ul className={cx(box, "divide-y divide-line")}>{b.ids.map((id) => { const c = candidate(id); return c && <li key={id}><button type="button" onClick={() => open(id)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-soft"><Score value={c.score} /><span className="min-w-0 flex-1"><span className="block font-semibold">{c.name}</span><span className="block truncate text-[13px] text-muted">{[role(c.role_id)?.title, c.current_company || c.college, c.notice_period && `${c.notice_period} notice`].filter(Boolean).join(", ")}</span></span><Badge tint={c.decision === "Rejected" ? decisionTint.Rejected : c.in_pipeline ? "sky" : "gray"}>{c.decision === "Rejected" ? "Rejected" : c.in_pipeline ? c.stage : "Not in funnel"}</Badge></button></li>; })}</ul>;
    case "interviews": return <ul className={cx(box, "divide-y divide-line")}>{b.ids.map((id) => { const i = data.interviews.find((x) => x.id === id), c = candidate(i?.candidate_id); return i && <li key={id} className="flex items-center gap-3 px-4 py-2.5"><CalendarDays size={17} className="shrink-0 text-brand" /><span className="min-w-0 flex-1"><button type="button" onClick={() => c && open(c.id)} className="font-semibold hover:underline">{c?.name ?? "Candidate"}</button><span className="block text-[13px] text-muted">{dateTime(i.starts_at)}, {i.round}{i.interviewer && `, ${i.interviewer}`}</span></span><Badge>{i.status}</Badge></li>; })}</ul>;
    case "table": return <div className={cx(box, "overflow-x-auto")}><table className="w-full text-left"><thead className="border-b border-line text-[13px] text-muted"><tr>{b.columns.map((c, i) => <th key={i} className="px-3 py-2 font-medium">{c}</th>)}</tr></thead><tbody className="divide-y divide-line">{b.rows.map((r, i) => <tr key={i}>{r.map((v, k) => <td key={k} className={cx("px-3 py-2 align-top", k === 0 ? "font-medium" : "min-w-20", typeof v === "number" && "tabular-nums")}>{v}</td>)}</tr>)}</tbody></table></div>;
    case "searches": return <ul className={cx(box, "divide-y divide-line")}>{b.strings.map((s) => <li key={s.query} className="px-4 py-3"><div className="mb-1.5 flex flex-wrap items-center gap-2"><span className="mr-auto font-semibold">{s.platform}: {s.name.toLowerCase()}</span><CopyButton text={s.query} /><a href={s.url} target="_blank" rel="noreferrer" className="inline-flex min-h-8 items-center gap-1 rounded-lg px-2 text-[13px] font-medium text-brand hover:underline"><ExternalLink size={14} />Open</a></div><code className="block text-[13px] break-words">{s.query}</code></li>)}</ul>;
    case "questions": return <div className={box}><div className="flex justify-end border-b border-line px-3 py-2"><CopyButton label="Copy questions" text={b.items.map((q, i) => `${i + 1}. ${q.question}`).join("\n")} /></div><ol className="divide-y divide-line">{b.items.map((q, i) => <li key={i}><details className="px-4 py-2.5"><summary className="font-medium">{q.question}</summary><p className="mt-1.5 text-muted">Good answer: {q.good}</p></details></li>)}</ol></div>;
    case "text": return <div className={box}><div className="flex items-center justify-between gap-3 border-b border-line px-4 py-2"><span className="min-w-0 truncate font-semibold">{b.title}</span><CopyButton text={b.text} /></div><p className="max-h-80 overflow-y-auto px-4 py-3 whitespace-pre-line">{b.text}</p></div>;
    case "link": return <Link href={b.href} className="mr-4 inline-flex items-center gap-1 font-medium text-brand hover:underline">{b.label}<ChevronRight size={15} /></Link>;
    case "draft": return <Draft b={b} m={m} index={index} />;
    case "jd": return <SaveRole b={b} m={m} />;
    case "change": return <Change b={b} m={m} />;
  }
}

function Draft({ b, m, index }: { b: Extract<CopilotBlock, { type: "draft" }>; m: Message; index: number }) {
  const { candidate, role, create, attempt, toast } = useWorkspace();
  const { patch } = useCopilot();
  const [saved, setSaved] = useState(false);
  const c = candidate(b.spec.candidateId);
  const edit = (p: { subject?: string; body?: string }) => { setSaved(false); patch(m.id, { answer: { ...m.answer!, blocks: m.answer!.blocks.map((x, i) => (i === index ? { ...b, ...p } : x)) } }); };
  return (
    <div className={cx(box, "space-y-2 p-3")}>
      {b.spec.channel !== "WhatsApp" && <Input aria-label={`Subject for ${c?.name}`} value={b.subject} onChange={(e) => edit({ subject: e.target.value })} className="font-medium" />}
      <Textarea aria-label={`Message to ${c?.name}`} rows={b.spec.channel === "WhatsApp" ? 7 : 11} value={b.body} onChange={(e) => edit({ body: e.target.value })} />
      <div className="flex flex-wrap gap-2"><CopyButton kind="primary" text={b.body} /><SendLinks email={c?.email ?? ""} phone={c?.phone ?? ""} subject={b.subject} body={b.body} />
        <Button size="sm" kind="ghost" disabled={saved || !c} onClick={() => attempt(async () => { await create("outreach", { candidate_id: c!.id, role_id: c!.role_id, candidate_name: c!.name, role_title: role(c!.role_id)?.title ?? "", channel: b.spec.channel, stage: b.spec.stage, tone: b.spec.tone, subject: b.subject, body: b.body }); setSaved(true); toast("Saved to history"); })}>{saved ? "Saved" : "Save to history"}</Button></div>
    </div>
  );
}

function SaveRole({ b, m }: { b: Extract<CopilotBlock, { type: "jd" }>; m: Message }) {
  const { create, attempt, toast } = useWorkspace();
  const { patch } = useCopilot();
  const [busy, setBusy] = useState(false);
  if (m.settled) return <p className="flex items-center gap-1.5 font-medium text-brand"><Check size={16} />Saved to Roles</p>;
  return <Button busy={busy} onClick={async () => { setBusy(true); if (await attempt(() => create("roles", b.role))) { patch(m.id, { settled: "done" }); toast(`${b.role.title} saved to Roles`); } setBusy(false); }}>Save to Roles</Button>;
}

function Change({ b, m }: { b: Extract<CopilotBlock, { type: "change" }>; m: Message }) {
  const { update, candidate, toast } = useWorkspace();
  const { patch } = useCopilot();
  const [busy, setBusy] = useState(false);
  if (m.settled) return <p className={cx("flex items-center gap-1.5 font-medium", m.settled === "done" ? "text-brand" : "text-muted")}>{m.settled === "done" ? <><Check size={16} />Saved</> : "Not changed"}</p>;
  const apply = async () => {
    setBusy(true);
    const ok = await Promise.all(b.changes.map((c) => candidate(c.id) ? update("candidates", c.id, c.patch) : false));
    const n = ok.filter(Boolean).length;
    if (n === b.changes.length) { patch(m.id, { settled: "done" }); toast(n === 1 ? `${candidate(b.changes[0].id)?.name} updated` : `${n} candidates updated`); } else toast(`${n} of ${b.changes.length} were updated. Try again.`, true);
    setBusy(false);
  };
  return <div className="flex flex-wrap gap-2"><Button busy={busy} onClick={apply}>{b.label}</Button><Button kind="plain" disabled={busy} onClick={() => patch(m.id, { settled: "skipped" })}>Cancel</Button></div>;
}
