"use client";
import { CircleAlert, CircleCheck } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { PROVIDERS, PROVIDER_IDS, type AiSettings, type ProviderId } from "@/lib/providers";
import { Button, Card, Confirm, Field, Input, SectionTitle, Segmented, Select } from "./ui";
import { api, useWorkspace } from "./workspace";

type Test = { ok: boolean; message: string; models: string[] };
const LIVE = "Live LLM", BUILTIN = "Built-in Smart Engine";

export function AiSettingsCard() {
  const { attempt, refresh, toast } = useWorkspace();
  const [s, setS] = useState<AiSettings | null>(null);
  const [f, setF] = useState({ provider: "openai" as ProviderId, base: "", model: "", key: "" });
  const [test, setTest] = useState<Test | null>(null), [models, setModels] = useState<string[]>([]), [busy, setBusy] = useState("");
  const listId = useId();
  const show = (next: AiSettings) => { setS(next); setF({ provider: next.provider, base: next.base, model: next.model, key: "" }); };
  useEffect(() => { void attempt(async () => show(await api<AiSettings>("ai-settings"))); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!s) return <Card><SectionTitle>AI provider</SectionTitle><p className="text-muted" role="status">Loading…</p></Card>;

  const p = PROVIDERS[f.provider], custom = f.provider === "custom";
  const base = custom ? f.base : p.base;
  const kept = !!s.keyHint && s.base === base.replace(/\/+$/, "");
  const set = (patch: Partial<typeof f>) => { setF((x) => ({ ...x, ...patch })); setTest(null); };
  const act = async (name: string, payload: unknown, done: string) => { setBusy(name); const next = await attempt(() => api<AiSettings>("ai-settings", "POST", payload)); if (next) { show(next); await refresh(); toast(done); } setBusy(""); return !!next; };
  const input = { provider: f.provider, base: custom ? f.base : "", model: f.model, key: f.key.trim() };
  return (
    <Card>
      <SectionTitle>AI provider</SectionTitle>
      <Segmented label="Answers come from" value={s.mode === "live" ? LIVE : BUILTIN} options={[LIVE, BUILTIN]} onChange={(v) => { const mode = v === LIVE ? "live" : "builtin"; if (mode !== s.mode) void act("mode", { action: "mode", mode }, mode === "live" ? "Live LLM is on" : "Built-in engine is on"); }} />
      <p className="mt-3 text-muted">{s.mode === "live" ? `Using ${s.source === "env" ? "the key set on the server" : "your saved key"}. Resume and candidate details are sent to the provider. If a call fails, the built-in engine answers instead. ${s.callsToday} of ${s.dailyLimit} calls used today.` : "Every tool works without a key, and no candidate data leaves this app. Add a key below to use a live model."}</p>
      <form className="mt-5 space-y-4 border-t border-line pt-5" autoComplete="off" onSubmit={async (e) => { e.preventDefault(); await act("save", { action: "save", ...input }, "Provider saved. Live LLM is on"); }}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Provider"><Select value={f.provider} onChange={(e) => { const provider = e.target.value as ProviderId; setModels([]); set({ provider, model: PROVIDERS[provider].model, base: "", key: "" }); }} options={PROVIDER_IDS.map((id) => ({ value: id, label: PROVIDERS[id].name }))} /></Field>
          <Field label="Model" hint={models.length ? `${models.length} models available. Type to search.` : "Test the connection to list your models."}><Input required value={f.model} list={listId} onChange={(e) => set({ model: e.target.value })} spellCheck={false} /></Field>
          <datalist id={listId}>{models.map((m) => <option key={m} value={m} />)}</datalist>
        </div>
        {custom && <Field label="Base URL" hint="Any OpenAI-compatible address, for example https://llm.example.com/v1"><Input required value={f.base} onChange={(e) => set({ base: e.target.value })} spellCheck={false} placeholder="https://" /></Field>}
        <div><Field label={custom ? "API key (optional)" : "API key"} hint={kept ? "Leave this empty to keep the saved key." : undefined}><Input type="password" autoComplete="new-password" spellCheck={false} required={!custom && !kept} value={f.key} onChange={(e) => set({ key: e.target.value })} placeholder={kept ? `Saved: ••••••••${s.keyHint}` : p.prefix ? `${p.prefix}…` : ""} /></Field>
          {p.keys && <a href={p.keys} target="_blank" rel="noreferrer" className="mt-1 inline-block text-[13px] font-medium text-brand hover:underline">Get a key from {p.name}</a>}</div>
        {test && <p role="status" className={`flex items-start gap-2 rounded-lg px-3 py-2.5 ${test.ok ? "bg-brand-soft text-brand-dark" : "bg-rose-soft text-rose"}`}>{test.ok ? <CircleCheck size={17} className="mt-0.5 shrink-0" /> : <CircleAlert size={17} className="mt-0.5 shrink-0" />}{test.message}</p>}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" busy={busy === "save"}>Save and use</Button>
          <Button kind="plain" busy={busy === "test"} disabled={!f.model || (!custom && !kept && !f.key.trim()) || (custom && !f.base)} onClick={async () => { setBusy("test"); setTest(null); const r = await attempt(() => api<Test>("ai-settings", "POST", { action: "test", ...input })); if (r) { setTest(r); if (r.models.length) setModels(r.models); } setBusy(""); }}>Test connection</Button>
          {s.keyHint && <Confirm title="Remove the saved key?" text={s.envKey ? "The key set on the server will be used instead." : "The built-in engine will answer until you add another key."} action="Remove key" onConfirm={() => act("remove", { action: "remove" }, "Key removed")}>{(ask) => <Button kind="ghost" onClick={ask}>Remove key</Button>}</Confirm>}
        </div>
        <p className="text-[13px] text-muted">The key is encrypted before it is stored and is never shown again. Everyone who can open this app uses the same provider.</p>
      </form>
    </Card>
  );
}
