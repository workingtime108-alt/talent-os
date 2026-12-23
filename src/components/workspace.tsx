"use client";
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { Candidate, Interview, Outreach, Role, Scorecard, Workspace } from "@/lib/types";

type Records = { roles: Role; candidates: Candidate; outreach: Outreach; scorecards: Scorecard; interviews: Interview };
type Name = keyof Records;
type Toast = { id: number; text: string; bad: boolean };
type Store = {
  data: Workspace;
  create: <N extends Name>(name: N, row: Partial<Records[N]>) => Promise<Records[N]>;
  update: <N extends Name>(name: N, id: string, patch: Partial<Records[N]>) => Promise<boolean>;
  remove: (name: Name, id: string) => Promise<void>;
  put: (c: Candidate) => void;
  refresh: () => Promise<void>;
  toast: (text: string, bad?: boolean) => void;
  attempt: <T>(work: () => Promise<T>) => Promise<T | undefined>;
  openId: string | null;
  open: (id: string | null) => void;
  role: (id: string | null | undefined) => Role | undefined;
  candidate: (id: string | null | undefined) => Candidate | undefined;
};
const Ctx = createContext<Store | null>(null);

export async function api<T>(path: string, method = "GET", payload?: unknown): Promise<T> {
  const form = payload instanceof FormData;
  let res: Response;
  try {
    res = await fetch(`/api/${path}`, { method, body: form ? payload : payload === undefined ? undefined : JSON.stringify(payload), headers: form || payload === undefined ? {} : { "content-type": "application/json" } });
  } catch { throw new Error("You seem to be offline. Check your connection and try again."); }
  const json = await res.json().catch(() => null);
  if (res.status === 401 && typeof window !== "undefined" && window.location.pathname !== "/login") {
    window.location.href = "/login";
    throw new Error("Your session has ended. Redirecting to sign in…");
  }
  if (!res.ok) throw new Error(json?.error ?? "Something went wrong. Try again.");
  return json as T;
}

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isLogin = pathname === "/login";
  const [data, setData] = useState<Workspace | null>(null);
  const [error, setError] = useState("");
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [openId, open] = useState<string | null>(null);
  const n = useRef(0), pop = useRef<HTMLDivElement>(null);
  const latest = useRef(data);
  latest.current = data;

  const toast = useCallback((text: string, bad = false) => {
    const id = ++n.current;
    setToasts((t) => [...t.slice(-2), { id, text, bad }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), bad ? 6000 : 3000);
  }, []);
  // Dialogs sit in the top layer. Showing the popover again puts messages above them.
  useEffect(() => { const p = pop.current; if (!p) return; if (p.matches(":popover-open")) p.hidePopover(); if (toasts.length) p.showPopover(); }, [toasts]);
  const refresh = useCallback(async () => {
    if (isLogin) return;
    try { setData(await api<Workspace>("workspace")); setError(""); }
    catch (e) { setError(e instanceof Error ? e.message : "The workspace could not be loaded."); }
  }, [isLogin]);
  useEffect(() => { if (!isLogin) void refresh(); }, [isLogin, refresh]);

  const store = useMemo<Store | null>(() => {
    if (!data) return null;
    const set = (name: Name, fn: (rows: never[]) => unknown[]) => setData((d) => d && { ...d, [name]: fn(d[name] as never[]) });
    const swap = (name: Name, row: { id: string }) => set(name, (rows: { id: string }[]) => (rows.some((r) => r.id === row.id) ? rows.map((r) => (r.id === row.id ? row : r)) : [row, ...rows]));
    return {
      data, openId, open, refresh, toast,
      put: (c) => swap("candidates", c),
      create: async (name, row) => { const made = await api<Records[typeof name]>(`records/${name}`, "POST", row); swap(name, made); return made; },
      update: async (name, id, patch) => {
        const before = (latest.current![name] as { id: string }[]).find((r) => r.id === id);
        if (before) swap(name, { ...before, ...patch } as { id: string });
        try { swap(name, await api(`records/${name}/${id}`, "PATCH", patch)); return true; }
        catch (e) { if (before) swap(name, before); toast(e instanceof Error ? e.message : "Not saved", true); return false; }
      },
      remove: async (name, id) => {
        await api(`records/${name}/${id}`, "DELETE");
        set(name, (rows: { id: string }[]) => rows.filter((r) => r.id !== id));
        if (name === "candidates") for (const t of ["outreach", "scorecards", "interviews"] as const) set(t, (rows: { candidate_id: string }[]) => rows.filter((r) => r.candidate_id !== id));
        if (name === "roles") for (const t of ["candidates", "outreach", "scorecards", "interviews"] as const) set(t, (rows: { role_id: string | null }[]) => rows.map((r) => (r.role_id === id ? { ...r, role_id: null } : r)));
      },
      attempt: async (work) => { try { return await work(); } catch (e) { toast(e instanceof Error ? e.message : "Something went wrong", true); return undefined; } },
      role: (id) => data.roles.find((r) => r.id === id),
      candidate: (id) => data.candidates.find((c) => c.id === id),
    };
  }, [data, openId, refresh, toast]);

  if (isLogin) return <>{children}</>;

  return (
    <>
      {store ? <Ctx value={store}>{children}</Ctx> : (
        <div className="grid min-h-dvh place-items-center p-6 text-center">
          {error ? (
            <div><p className="font-semibold">The workspace did not load</p><p className="mt-1 text-muted">{error}</p>
              <button onClick={() => void refresh()} className="mt-4 rounded-lg bg-brand px-4 py-2 font-medium text-white">Try again</button></div>
          ) : <p className="text-muted" role="status">Loading your workspace…</p>}
        </div>
      )}
      <div aria-live="polite" className="no-print"><div ref={pop} popover="manual" className="pointer-events-none fixed inset-x-4 top-auto bottom-20 m-0 w-auto flex-col items-center gap-2 border-0 bg-transparent p-0 open:flex md:bottom-6">
        {toasts.map((t) => <div key={t.id} className={`rounded-lg px-4 py-2.5 font-medium text-white shadow-lg ${t.bad ? "bg-rose" : "bg-ink"}`}>{t.text}</div>)}
      </div></div>
    </>
  );
}
export function useWorkspace(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error("useWorkspace needs WorkspaceProvider");
  return s;
}
