"use client";
import { Check, Copy, Download, LoaderCircle, Plus, Search, X } from "lucide-react";
import { useEffect, useId, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { copyText } from "@/lib/browser";
import { exportRows, type Row } from "@/lib/export";
import type { Decision, EngineName } from "@/lib/types";
import { useWorkspace } from "./workspace";

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");
const field = "w-full min-w-0 rounded-lg border border-line bg-white px-3 py-2 text-ink placeholder:text-muted/70 hover:border-muted/50 focus:border-brand focus:outline-2 focus:outline-offset-0 focus:outline-brand/25 disabled:bg-soft";

export function Button({ kind = "primary", size = "md", busy, className, children, ...p }: ComponentProps<"button"> & { kind?: "primary" | "plain" | "ghost" | "danger"; size?: "sm" | "md"; busy?: boolean }) {
  return (
    <button type="button" {...p} disabled={p.disabled || busy} className={cx(
      "inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg font-medium whitespace-nowrap transition-colors disabled:opacity-50",
      size === "sm" ? "min-h-8 px-2.5 text-[13px]" : "min-h-10 px-4",
      kind === "primary" && "bg-brand text-white hover:bg-brand-dark", kind === "plain" && "border border-line bg-white hover:bg-soft",
      kind === "ghost" && "text-muted hover:bg-soft hover:text-ink", kind === "danger" && "bg-rose text-white hover:bg-rose/90", className)}>
      {busy && <LoaderCircle size={15} className="animate-spin" />}{children}
    </button>
  );
}
export function Field({ label, hint, children, className }: { label: string; hint?: string; children: ReactNode; className?: string }) {
  return <label className={cx("block min-w-0", className)}><span className="mb-1 block text-[13px] font-medium">{label}</span>{children}{hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}</label>;
}
export const Input = ({ className, ...p }: ComponentProps<"input">) => <input {...p} className={cx(field, className)} />;
export const Textarea = ({ className, ...p }: ComponentProps<"textarea">) => <textarea {...p} className={cx(field, "resize-y leading-relaxed", className)} />;
export function Select({ options, className, ...p }: Omit<ComponentProps<"select">, "children"> & { options: readonly (string | { value: string; label: string })[] }) {
  return <select {...p} className={cx(field, "pr-8", className)}>{options.map((o) => { const v = typeof o === "string" ? { value: o, label: o } : o; return <option key={v.value} value={v.value}>{v.label}</option>; })}</select>;
}
export function RoleSelect({ value, onChange, any, track, ...p }: { value: string; onChange: (id: string) => void; any?: string; track?: string } & Omit<ComponentProps<"select">, "value" | "onChange" | "children">) {
  const { data } = useWorkspace();
  const roles = data.roles.filter((r) => !track || r.track === track);
  return <Select {...p} value={value} onChange={(e) => onChange(e.target.value)} options={[...(any !== undefined ? [{ value: "", label: any }] : roles.length ? [] : [{ value: "", label: "No roles yet" }]), ...roles.map((r) => ({ value: r.id, label: `${r.title}${r.track === "campus" ? " (campus)" : ""}` }))]} />;
}
export function CandidateSelect({ value, onChange, any = "Choose a candidate" }: { value: string; onChange: (id: string) => void; any?: string }) {
  const { data, role } = useWorkspace();
  return <Select value={value} onChange={(e) => onChange(e.target.value)} options={[{ value: "", label: any }, ...[...data.candidates].sort((a, b) => a.name.localeCompare(b.name)).map((c) => ({ value: c.id, label: `${c.name}${role(c.role_id) ? `, ${role(c.role_id)!.title}` : ""}` }))]} />;
}
export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: readonly T[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1 rounded-lg bg-soft p-1">
      {options.map((o) => <button key={o} type="button" role="radio" aria-checked={o === value} onClick={() => onChange(o)} className={cx("min-h-8 flex-1 rounded-md px-3 text-[13px] font-medium whitespace-nowrap", o === value ? "bg-white text-ink shadow-sm" : "text-muted hover:text-ink")}>{o}</button>)}
    </div>
  );
}
export function Tabs<T extends string>({ value, options, onChange }: { value: T; options: readonly { id: T; label: string; count?: number }[]; onChange: (v: T) => void }) {
  return (
    <div role="tablist" className="flex gap-6 overflow-x-auto border-b border-line">
      {options.map((o) => <button key={o.id} type="button" role="tab" aria-selected={o.id === value} onClick={() => onChange(o.id)} className={cx("-mb-px min-h-11 border-b-2 font-medium whitespace-nowrap", o.id === value ? "border-brand text-ink" : "border-transparent text-muted hover:text-ink")}>
        {o.label}{o.count !== undefined && <span className="ml-1.5 text-[13px] font-normal text-muted tabular-nums">{o.count}</span>}</button>)}
    </div>
  );
}
export const Card = ({ className, children }: { className?: string; children: ReactNode }) => <section className={cx("min-w-0 rounded-xl border border-line bg-white p-4 md:p-5", className)}>{children}</section>;
export function PageHeader({ title, intro, children }: { title: string; intro: string; children?: ReactNode }) {
  return <header className="mb-5 flex flex-wrap items-end justify-between gap-3"><div className="max-w-2xl"><h1 className="text-2xl font-semibold tracking-tight">{title}</h1><p className="mt-0.5 text-muted">{intro}</p></div>{children && <div className="flex flex-wrap gap-2">{children}</div>}</header>;
}
export function SectionTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return <div className="mb-3 flex min-h-8 flex-wrap items-center justify-between gap-2"><h2 className="text-base font-semibold">{children}</h2>{aside}</div>;
}
export type Tint = "green" | "amber" | "rose" | "sky" | "gray";
const TINTS: Record<Tint, string> = { green: "bg-brand-soft text-brand-dark", amber: "bg-amber-soft text-amber", rose: "bg-rose-soft text-rose", sky: "bg-sky-soft text-sky", gray: "bg-soft text-muted" };
export const Badge = ({ tint = "gray", children, title }: { tint?: Tint; children: ReactNode; title?: string }) => <span title={title} className={cx("inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium", TINTS[tint])}>{children}</span>;
export const scoreTint = (s: number): Tint => (s >= 78 ? "green" : s >= 62 ? "sky" : s >= 42 ? "amber" : "rose");
export const decisionTint: Record<Decision, Tint> = { New: "gray", Shortlisted: "green", Hold: "amber", Rejected: "rose" };
export const Score = ({ value }: { value: number | null }) => value === null ? <span className="whitespace-nowrap text-muted">Not scored</span> : <span className={cx("inline-block min-w-10 rounded-md px-2 py-0.5 text-center font-semibold tabular-nums", TINTS[scoreTint(value)])}>{value}</span>;
export const EngineTag = ({ engine }: { engine: EngineName }) => <Badge tint={engine === "llm" ? "sky" : "gray"}>{engine === "llm" ? "Written by live LLM" : "Built-in engine"}</Badge>;
export const Bar = ({ value, tint = "green" }: { value: number; tint?: Tint }) => <div className="h-2 overflow-hidden rounded-full bg-soft"><div className={cx("h-full rounded-full transition-[width]", { green: "bg-brand", amber: "bg-[#d99a1c]", rose: "bg-rose", sky: "bg-sky", gray: "bg-muted" }[tint])} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} /></div>;

export function Empty({ title, text, children }: { title: string; text: string; children?: ReactNode }) {
  return <div className="px-4 py-10 text-center"><p className="font-semibold">{title}</p><p className="mx-auto mt-1 max-w-sm text-muted">{text}</p>{children && <div className="mt-4 flex justify-center gap-2">{children}</div>}</div>;
}
export function CopyButton({ text, label = "Copy", kind = "plain", size = "sm" }: { text: string; label?: string; kind?: "primary" | "plain"; size?: "sm" | "md" }) {
  const [done, setDone] = useState(false);
  const { toast } = useWorkspace();
  useEffect(() => { if (!done) return; const t = setTimeout(() => setDone(false), 1800); return () => clearTimeout(t); }, [done]);
  return <Button kind={kind} size={size} onClick={async () => { try { await copyText(text); setDone(true); } catch { toast("Copying was blocked. Select the text and copy it.", true); } }}>{done ? <Check size={15} /> : <Copy size={15} />}{done ? "Copied" : label}</Button>;
}
export function ExportButtons({ name, rows }: { name: string; rows: () => Row[] }) {
  const { attempt } = useWorkspace();
  return <>{(["csv", "xlsx"] as const).map((f) => <Button key={f} kind="plain" onClick={() => attempt(() => exportRows(name, rows(), f))}><Download size={15} />{f === "csv" ? "CSV" : "Excel"}</Button>)}</>;
}
export function Dialog({ title, open, onClose, children, side, fill }: { title: string; open: boolean; onClose: () => void; children: ReactNode; side?: boolean; fill?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => { const d = ref.current; if (!d) return; if (open && !d.open) d.showModal(); if (!open && d.open) d.close(); }, [open]);
  return (
    <dialog ref={ref} aria-labelledby={id} onClose={onClose} onMouseDown={(e) => { if (e.target === ref.current) onClose(); }} className={cx("bg-white text-ink shadow-2xl", side ? "m-0 ml-auto h-dvh max-h-none w-full max-w-xl" : "m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg rounded-xl")}>
      {open && <div className={cx("flex flex-col", fill ? "h-full" : side && "min-h-full")}>
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-line bg-white px-5 py-3"><h2 id={id} className="min-w-0 truncate text-lg font-semibold">{title}</h2><button type="button" onClick={onClose} aria-label="Close" className="grid size-9 shrink-0 place-items-center rounded-lg text-muted hover:bg-soft"><X size={18} /></button></div>
        <div className={fill ? "min-h-0 flex-1" : "p-5"}>{children}</div>
      </div>}
    </dialog>
  );
}
export function Confirm({ title, text, action, onConfirm, children }: { title: string; text: string; action: string; onConfirm: () => Promise<unknown>; children: (ask: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false), [busy, setBusy] = useState(false);
  const { attempt } = useWorkspace();
  return <>{children(() => setOpen(true))}<Dialog title={title} open={open} onClose={() => setOpen(false)}><p>{text}</p><div className="mt-5 flex justify-end gap-2"><Button kind="plain" onClick={() => setOpen(false)}>Cancel</Button><Button kind="danger" busy={busy} onClick={async () => { setBusy(true); await attempt(onConfirm); setBusy(false); setOpen(false); }}>{action}</Button></div></Dialog></>;
}
export function TagInput({ value, onChange, placeholder, label }: { value: string[]; onChange: (v: string[]) => void; placeholder?: string; label: string }) {
  const [text, setText] = useState("");
  const add = () => { const next = text.split(",").map((t) => t.trim()).filter((t) => t && !value.some((v) => v.toLowerCase() === t.toLowerCase())); if (next.length) onChange([...value, ...next]); setText(""); };
  return (
    <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-line bg-white p-1.5 focus-within:border-brand">
      {value.map((v) => <span key={v} className="inline-flex items-center gap-1 rounded-md bg-soft py-0.5 pr-1 pl-2 text-[13px]">{v}<button type="button" aria-label={`Remove ${v}`} onClick={() => onChange(value.filter((x) => x !== v))} className="grid size-5 place-items-center rounded text-muted hover:bg-line hover:text-ink"><X size={13} /></button></span>)}
      <input aria-label={label} value={text} placeholder={value.length ? "" : placeholder} onChange={(e) => setText(e.target.value)} onBlur={add} onKeyDown={(e) => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); add(); } if (e.key === "Backspace" && !text) onChange(value.slice(0, -1)); }} className="min-h-7 min-w-24 flex-1 bg-transparent px-1.5 outline-none placeholder:text-muted/70" />
      {text && <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={add} aria-label="Add" className="grid size-7 place-items-center rounded text-brand"><Plus size={16} /></button>}
    </div>
  );
}
export const SearchBox = ({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) => <div className="relative min-w-44 flex-1"><Search size={15} className="absolute top-1/2 left-3 -translate-y-1/2 text-muted" /><Input type="search" aria-label={placeholder} placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} className="pl-9" /></div>;

export const Bullets = ({ items, className }: { items: string[]; className?: string }) => <ul className={cx("list-disc space-y-1 pl-5 marker:text-muted", className)}>{items.map((t, i) => <li key={i}>{t}</li>)}</ul>;
export const date = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
export const dateTime = (iso: string) => new Date(iso).toLocaleString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" });
export { expRange } from "@/lib/jd-text";
