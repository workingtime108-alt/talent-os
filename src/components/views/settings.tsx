"use client";
import { useState } from "react";
import type { Workspace } from "@/lib/types";
import { AiSettingsCard } from "../ai-settings";
import { BackupCard } from "../backup";
import { ChangePasswordCard, TeamUsersCard } from "../team-users";
import { Button, Card, Confirm, Field, Input, PageHeader, SectionTitle } from "../ui";
import { api, useWorkspace } from "../workspace";

export function SettingsView() {
  const { data, refresh, attempt, toast } = useWorkspace();
  const [s, setS] = useState(data.settings), [busy, setBusy] = useState("");
  const isAdmin = data.currentUser.role === "admin";
  const run = (action: string, done: string) => async () => { await api("data", "POST", { action }); await refresh(); toast(done); };
  const sample = data.candidates.some((c) => c.is_sample) || data.roles.some((r) => r.is_sample);
  const own = [data.roles, data.candidates, data.outreach, data.scorecards, data.interviews].reduce((n, l) => n + (l as { is_sample: boolean }[]).filter((x) => !x.is_sample).length, 0);
  return (
    <>
      <PageHeader title="Settings" intro={isAdmin ? "Team accounts, password, AI provider, backups and workspace data." : "Your account password and workspace info."} />
      <div className="max-w-2xl space-y-5">
        {isAdmin && <TeamUsersCard />}
        <ChangePasswordCard />
        {isAdmin ? (
          <>
            <Card><SectionTitle>Message signature</SectionTitle><form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); setBusy("save"); if (await attempt(() => api<Workspace["settings"]>("settings", "PUT", s))) { await refresh(); toast("Saved"); } setBusy(""); }}>
              <div className="grid gap-4 sm:grid-cols-2"><Field label="Company name"><Input value={s.company} onChange={(e) => setS({ ...s, company: e.target.value })} /></Field><Field label="Recruiter name"><Input value={s.recruiter} onChange={(e) => setS({ ...s, recruiter: e.target.value })} /></Field></div><p className="text-[13px] text-muted">Used in outreach messages and calendar invites for everyone in this workspace.</p><Button type="submit" busy={busy === "save"}>Save</Button></form></Card>
            <AiSettingsCard />
            <BackupCard />
            <Card><SectionTitle>Workspace data</SectionTitle><p className="text-muted">{data.roles.length} roles, {data.candidates.length} candidates, {data.interviews.length} interviews. You have added {own} records of your own.</p>
              <div className="mt-4 flex flex-wrap gap-2">
                {sample ? <Confirm title="Clear sample data?" text="All sample roles, candidates, messages, scorecards and interviews will be removed. Your own records stay, and so does any sample role you have added your own candidates to." action="Clear sample data" onConfirm={run("clear-sample", "Sample data cleared")}>{(ask) => <Button kind="plain" onClick={ask}>Clear sample data</Button>}</Confirm>
                  : <Button kind="plain" busy={busy === "restore"} onClick={async () => { setBusy("restore"); await attempt(run("restore-sample", "Sample data restored")); setBusy(""); }}>Restore sample data</Button>}
                {own > 0 && <Confirm title="Delete everything?" text={`This permanently deletes all roles, candidates, resumes, messages, scorecards and interviews, including the ${own} records you added.`} action="Delete everything" onConfirm={run("clear-all", "Workspace is empty")}>{(ask) => <Button kind="ghost" onClick={ask}>Delete everything</Button>}</Confirm>}
              </div></Card>
          </>
        ) : (
          <Card>
            <SectionTitle>Workspace administration</SectionTitle>
            <p className="text-sm text-muted">
              You are signed in as <strong>{data.currentUser.name}</strong> (@{data.currentUser.username}, role: <strong>{data.currentUser.role}</strong>).
              Global AI provider settings, backups, and team management are restricted to Admins.
            </p>
          </Card>
        )}
      </div>
    </>
  );
}
