"use client";
import { Download, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { newId } from "@/lib/browser";
import { saveBlob } from "@/lib/export";
import { Bar, Button, Card, date, Dialog, SectionTitle } from "./ui";
import { api, useWorkspace } from "./workspace";

const LABELS = { settings: "settings", roles: "roles", candidates: "candidates", resume_files: "resume files", outreach: "messages", scorecards: "scorecards", interviews: "interviews" };
type Table = keyof typeof LABELS;
type Backup = { exported_at: string; tables: Partial<Record<Table, unknown[]>> };
const TABLES = Object.keys(LABELS) as Table[];
const LIMIT = 1_000_000;

function readBackup(text: string): Backup {
  let json: { app?: unknown; version?: unknown; complete?: unknown; exported_at?: unknown; tables?: Record<string, unknown> };
  try { json = JSON.parse(text); } catch { throw new Error("This file is not a complete TalentOS backup"); }
  if (json?.app !== "talentos" || typeof json.tables !== "object" || !json.tables) throw new Error("This file is not a TalentOS backup");
  if (json.version !== 1) throw new Error("This backup was made by a newer version of TalentOS");
  if (json.complete !== true) throw new Error("This backup was cut short. Download it again.");
  return { exported_at: String(json.exported_at ?? ""), tables: Object.fromEntries(TABLES.map((t) => [t, Array.isArray(json.tables![t]) ? json.tables![t] : []])) };
}
/** Hosts limit the size of one request, so rows travel in parts and are applied together at the end. */
function split(b: Backup) {
  const parts: { unit: number; slice: number; kind: Table; payload: string }[] = [];
  let unit = 0;
  for (const kind of TABLES) {
    let batch: string[] = [], size = 0;
    const flush = () => {
      if (!batch.length) return;
      const text = `[${batch.join(",")}]`;
      for (let at = 0, slice = 0; at < text.length; at += LIMIT, slice++) parts.push({ unit, slice, kind, payload: text.slice(at, at + LIMIT) });
      unit++; batch = []; size = 0;
    };
    for (const row of b.tables[kind] ?? []) { const text = JSON.stringify(row); if (size + text.length > LIMIT) flush(); batch.push(text); size += text.length + 1; }
    flush();
  }
  return parts;
}

export function BackupCard() {
  const { attempt, refresh, toast } = useWorkspace();
  const [busy, setBusy] = useState(false), [file, setFile] = useState<Backup | null>(null), [mode, setMode] = useState<"merge" | "replace">("merge"), [progress, setProgress] = useState<number | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const download = async () => {
    setBusy(true);
    await attempt(async () => {
      const res = await fetch("/api/backup").catch(() => null);
      if (!res?.ok) throw new Error("The backup could not be made. Try again.");
      const blob = await res.blob().catch(() => null);
      if (!blob || !(await blob.slice(-20).text()).endsWith('"complete":true}')) throw new Error("The backup was cut short. Try again.");
      saveBlob(blob, `talentos-backup-${new Date().toLocaleDateString("en-CA")}.json`);
      toast("Backup downloaded");
    });
    setBusy(false);
  };
  const restore = async () => {
    const parts = split(file!), importId = newId();
    setProgress(0);
    const counts = await attempt(async () => {
      if (!parts.length) throw new Error("This backup is empty");
      for (const [i, part] of parts.entries()) { await api("backup", "POST", { action: "part", importId, ...part }); setProgress(((i + 1) / (parts.length + 1)) * 100); }
      return api<Record<string, number>>("backup", "POST", { action: "apply", importId, parts: parts.length, mode });
    });
    setProgress(null);
    if (counts) { setFile(null); await refresh(); toast(`Restored ${counts.roles ?? 0} roles and ${counts.candidates ?? 0} candidates`); }
  };
  return (
    <Card><SectionTitle>Backup and restore</SectionTitle>
      <p className="text-muted">One file with every role, candidate, resume, message, scorecard and interview. It holds personal data, so store it safely. Your AI key is not included.</p>
      <div className="mt-4 flex flex-wrap gap-2"><Button busy={busy} onClick={download}><Download size={16} />Download backup</Button><Button kind="plain" onClick={() => input.current?.click()}><Upload size={16} />Restore from a file</Button>
        <input ref={input} type="file" accept=".json,application/json" aria-label="Backup file" className="sr-only" tabIndex={-1} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void attempt(async () => { setFile(readBackup(await f.text())); setMode("merge"); }); }} /></div>
      <Dialog title="Restore this backup?" open={!!file} onClose={() => { if (progress === null) setFile(null); }}>{file && <>
        <p>{file.exported_at && !Number.isNaN(Date.parse(file.exported_at)) ? `Made on ${date(file.exported_at)}. ` : ""}Contains {TABLES.filter((t) => t !== "settings" && file.tables[t]?.length).map((t) => `${file.tables[t]!.length} ${LABELS[t]}`).join(", ") || "no records"}.</p>
        <fieldset className="mt-4 space-y-2" disabled={progress !== null}><legend className="sr-only">How to restore</legend>
          {([["merge", "Add to this workspace", "Records from the file are added. Where both have the same record, the file's version is kept."], ["replace", "Replace this workspace", "Everything here now is deleted first, including your own records."]] as const).map(([v, label, text]) => <label key={v} className={`flex cursor-pointer gap-3 rounded-lg border p-3 ${mode === v ? "border-brand bg-brand-soft" : "border-line"}`}><input type="radio" name="restore-mode" className="mt-1 accent-brand" checked={mode === v} onChange={() => setMode(v)} /><span><span className="block font-medium">{label}</span><span className="block text-[13px] text-muted">{text}</span></span></label>)}</fieldset>
        {progress !== null && <div className="mt-4" role="status"><p className="mb-1.5 text-[13px]">Restoring. Keep this page open.</p><Bar value={progress} /></div>}
        <div className="mt-5 flex justify-end gap-2"><Button kind="plain" disabled={progress !== null} onClick={() => setFile(null)}>Cancel</Button><Button kind={mode === "replace" ? "danger" : "primary"} busy={progress !== null} onClick={restore}>{mode === "replace" ? "Replace everything" : "Restore"}</Button></div></>}</Dialog>
    </Card>
  );
}
