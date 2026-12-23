"use client";
import { CalendarDays, ClipboardCheck, FileText, Filter, Home, Mail, Menu, ScanSearch, Settings, Sparkles, Telescope, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { CandidateDrawer } from "./candidate";
import { CopilotProvider } from "./copilot";
import { cx } from "./ui";
import { useWorkspace } from "./workspace";

const NAV = [
  { group: "", items: [{ href: "/", label: "Overview", icon: Home }, { href: "/copilot", label: "AI Copilot", icon: Sparkles }, { href: "/roles", label: "Roles & JD builder", icon: FileText }] },
  { group: "Find", items: [{ href: "/sourcing", label: "Sourcing copilot", icon: Telescope }, { href: "/screener", label: "Resume screener", icon: ScanSearch }, { href: "/outreach", label: "Outreach studio", icon: Mail }] },
  { group: "Assess", items: [{ href: "/interviews", label: "Interview prep", icon: CalendarDays }, { href: "/scorecards", label: "Scorecards", icon: ClipboardCheck }] },
  { group: "Track", items: [{ href: "/funnel", label: "Hiring funnel", icon: Filter }] },
];
const BOTTOM = [{ href: "/", label: "Home", icon: Home }, { href: "/screener", label: "Screen", icon: ScanSearch }, { href: "/funnel", label: "Funnel", icon: Filter }, { href: "/interviews", label: "Interviews", icon: CalendarDays }];

function Mark() {
  return <span className="flex items-center gap-2.5 text-lg font-semibold tracking-tight text-white"><svg viewBox="0 0 32 32" className="size-7" aria-hidden><rect width="32" height="32" rx="8" fill="#2f9169" /><path d="M8 9h16M11 16h10M14 23h4" stroke="#fff" strokeWidth="3" strokeLinecap="round" /></svg>TalentOS</span>;
}
function EngineStatus() {
  const { data: { engine } } = useWorkspace();
  return (
    <Link href="/settings" className="block rounded-lg border border-white/15 px-3 py-2 text-[13px] text-white/90 hover:bg-white/10">
      <span className="flex items-center gap-2 font-medium"><span className={cx("size-2 rounded-full", engine.live ? "bg-[#6cc3ff]" : "bg-[#6fd6a5]")} />{engine.live ? "Live LLM Connected" : "Built-in Smart Engine"}</span>
      {engine.live && <span className="block truncate pl-4 text-xs text-white/60">{engine.provider}, {engine.model}</span>}
    </Link>
  );
}
function NavLinks({ path }: { path: string }) {
  const link = (href: string, label: string, Icon: typeof Home) => {
    const on = href === "/" ? path === "/" : path.startsWith(href);
    return <Link key={href} href={href} aria-current={on ? "page" : undefined} className={cx("flex min-h-10 items-center gap-3 rounded-lg px-3 font-medium", on ? "bg-white/14 text-white" : "text-white/70 hover:bg-white/8 hover:text-white")}><Icon size={17} strokeWidth={1.8} />{label}</Link>;
  };
  return (
    <nav aria-label="Main" className="flex flex-1 flex-col gap-4 overflow-y-auto">
      {NAV.map((g) => <div key={g.group} className="space-y-0.5">{g.group && <p className="px-3 pb-1 text-xs text-white/50">{g.group}</p>}{g.items.map((i) => link(i.href, i.label, i.icon))}</div>)}
      <div className="mt-auto">{link("/settings", "Settings", Settings)}</div>
    </nav>
  );
}

export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const [menu, setMenu] = useState(false);
  useEffect(() => setMenu(false), [path]);
  useEffect(() => { const esc = (e: KeyboardEvent) => e.key === "Escape" && setMenu(false); addEventListener("keydown", esc); return () => removeEventListener("keydown", esc); }, []);
  return (
    <CopilotProvider><div className="md:pl-60">
      <a href="#main" className="sr-only z-50 rounded-lg bg-white px-4 py-2 focus:not-sr-only focus:fixed focus:top-3 focus:left-3">Skip to content</a>
      <aside className="no-print fixed inset-y-0 left-0 z-30 hidden w-60 flex-col gap-6 bg-forest p-4 md:flex"><Link href="/" className="px-2 pt-1"><Mark /></Link><NavLinks path={path} /><EngineStatus /></aside>
      <div className="no-print sticky top-0 z-20 flex h-14 items-center justify-between bg-forest px-4 md:hidden"><Link href="/"><Mark /></Link><button type="button" onClick={() => setMenu(true)} aria-label="Open menu" aria-expanded={menu} className="grid size-10 place-items-center rounded-lg text-white"><Menu size={20} /></button></div>
      {menu && <div className="fixed inset-0 z-40 md:hidden"><button type="button" aria-label="Close menu" className="absolute inset-0 bg-forest/50" onClick={() => setMenu(false)} />
        <div role="dialog" aria-modal="true" aria-label="Menu" className="absolute inset-y-0 right-0 flex w-72 max-w-[85vw] flex-col gap-5 bg-forest p-4"><div className="flex items-center justify-between"><Mark /><button type="button" autoFocus onClick={() => setMenu(false)} aria-label="Close menu" className="grid size-10 place-items-center text-white"><X size={20} /></button></div><NavLinks path={path} /><EngineStatus /></div></div>}
      <main id="main" className="mx-auto max-w-[1280px] px-4 pt-5 pb-36 md:px-8 md:pt-7 md:pb-24">{children}</main>
      <nav aria-label="Shortcuts" className="no-print fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] md:hidden">
        {BOTTOM.map(({ href, label, icon: Icon }) => { const on = href === "/" ? path === "/" : path.startsWith(href); return <Link key={href} href={href} aria-current={on ? "page" : undefined} className={cx("flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs", on ? "font-semibold text-brand" : "text-muted")}><Icon size={19} strokeWidth={1.8} />{label}</Link>; })}
        <button type="button" onClick={() => setMenu(true)} className="flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs text-muted"><Menu size={19} strokeWidth={1.8} />More</button>
      </nav>
      <CandidateDrawer />
    </div></CopilotProvider>
  );
}
