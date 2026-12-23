"use client";
import { KeyRound, Shield, UserPlus } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import type { TeamUser, UserRole } from "@/lib/types";
import { Badge, Button, Card, Field, Input, SectionTitle, Select, date } from "./ui";
import { api, useWorkspace } from "./workspace";

const ROLE_OPTIONS = [
  { value: "recruiter", label: "Recruiter (Full TA access)" },
  { value: "viewer", label: "Viewer (Read-only)" },
  { value: "admin", label: "Admin (Full + Team & Settings)" },
] as const;

export function ChangePasswordCard() {
  const { attempt, toast } = useWorkspace();
  const [currentPassword, setCurrent] = useState("");
  const [newPassword, setNew] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (newPassword !== confirm) {
      toast("New passwords do not match", true);
      return;
    }
    setBusy(true);
    const ok = await attempt(() =>
      api("auth/change-password", "POST", { currentPassword, newPassword }),
    );
    if (ok) {
      setCurrent("");
      setNew("");
      setConfirm("");
      toast("Password updated");
    }
    setBusy(false);
  }

  return (
    <Card>
      <SectionTitle>Change your password</SectionTitle>
      <form onSubmit={onSubmit} className="space-y-4">
        <Field label="Current password">
          <Input
            type="password"
            required
            autoComplete="current-password"
            value={currentPassword}
            onChange={(e) => setCurrent(e.target.value)}
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="New password" hint="At least 8 characters">
            <Input
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNew(e.target.value)}
            />
          </Field>
          <Field label="Confirm new password">
            <Input
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />
          </Field>
        </div>
        <Button type="submit" busy={busy}>
          <KeyRound size={15} /> Update password
        </Button>
      </form>
    </Card>
  );
}

export function TeamUsersCard() {
  const { data: { currentUser }, attempt, toast } = useWorkspace();
  const [users, setUsers] = useState<TeamUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [busyId, setBusyId] = useState("");
  const [resetId, setResetId] = useState<string | null>(null);
  const [resetPass, setResetPass] = useState("");

  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<UserRole>("recruiter");
  const [password, setPassword] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    const res = await attempt(() => api<{ users: TeamUser[] }>("users"));
    if (res) setUsers(res.users);
    setLoading(false);
  }, [attempt]);

  useEffect(() => { void load(); }, [load]);

  async function addUser(e: React.FormEvent) {
    e.preventDefault();
    setAdding(true);
    const res = await attempt(() =>
      api<{ user: TeamUser }>("users", "POST", {
        username: username.trim().toLowerCase(),
        display_name: displayName.trim(),
        email: email.trim(),
        role,
        password,
      }),
    );
    if (res) {
      setUsers((prev) => [...prev, res.user]);
      setUsername("");
      setDisplayName("");
      setEmail("");
      setRole("recruiter");
      setPassword("");
      toast(`Created account @${res.user.username}`);
    }
    setAdding(false);
  }

  async function patchUser(id: string, patch: Record<string, unknown>, message: string) {
    setBusyId(id);
    const res = await attempt(() => api<{ user: TeamUser }>(`users/${id}`, "PATCH", patch));
    if (res) {
      setUsers((prev) => prev.map((u) => (u.id === id ? res.user : u)));
      toast(message);
    }
    setBusyId("");
  }

  return (
    <Card>
      <SectionTitle aside={<Badge tint="green"><Shield size={12} /> Admin only</Badge>}>
        Team &amp; Users
      </SectionTitle>
      <p className="mb-4 text-sm text-muted">
        Create separate logins for your recruiting team. Each person gets their own username, password, and role.
      </p>

      {loading ? (
        <p className="text-sm text-muted">Loading users…</p>
      ) : (
        <div className="mb-6 divide-y divide-line rounded-lg border border-line">
          {users.map((u) => {
            const isSelf = u.id === currentUser.id;
            return (
              <div key={u.id} className="space-y-2 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-ink">{u.display_name}</span>
                      <span className="text-xs text-muted">@{u.username}</span>
                      {isSelf && <Badge tint="sky">You</Badge>}
                      {!u.is_active && <Badge tint="rose">Inactive</Badge>}
                    </div>
                    <p className="text-xs text-muted">
                      {u.email ? `${u.email} · ` : ""}
                      {u.last_login_at ? `Last login ${date(u.last_login_at)}` : "Never signed in"}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Select
                      aria-label={`Role for ${u.username}`}
                      disabled={isSelf || busyId === u.id}
                      value={u.role}
                      options={[
                        { value: "admin", label: "Admin" },
                        { value: "recruiter", label: "Recruiter" },
                        { value: "viewer", label: "Viewer" },
                      ]}
                      onChange={(e) => void patchUser(u.id, { role: e.target.value }, `Updated role for @${u.username}`)}
                      className="!w-auto !py-1 text-xs"
                    />
                    <Button
                      type="button"
                      kind="plain"
                      size="sm"
                      onClick={() => {
                        setResetId(resetId === u.id ? null : u.id);
                        setResetPass("");
                      }}
                    >
                      Reset password
                    </Button>
                    {!isSelf && (
                      <Button
                        type="button"
                        kind={u.is_active ? "ghost" : "plain"}
                        size="sm"
                        busy={busyId === u.id}
                        onClick={() =>
                          void patchUser(
                            u.id,
                            { is_active: !u.is_active },
                            u.is_active ? `Deactivated @${u.username}` : `Activated @${u.username}`,
                          )
                        }
                      >
                        {u.is_active ? "Deactivate" : "Activate"}
                      </Button>
                    )}
                  </div>
                </div>
                {resetId === u.id && (
                  <form
                    className="flex flex-wrap items-end gap-2 rounded-lg bg-soft/60 p-3"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      await patchUser(u.id, { password: resetPass }, `Password reset for @${u.username}`);
                      setResetId(null);
                      setResetPass("");
                    }}
                  >
                    <Field label={`New temporary password for @${u.username}`} className="flex-1">
                      <Input
                        type="password"
                        required
                        minLength={8}
                        placeholder="Min 8 characters"
                        value={resetPass}
                        onChange={(e) => setResetPass(e.target.value)}
                      />
                    </Field>
                    <Button type="submit" size="sm" busy={busyId === u.id}>Save password</Button>
                    <Button type="button" kind="ghost" size="sm" onClick={() => setResetId(null)}>Cancel</Button>
                  </form>
                )}
              </div>
            );
          })}
        </div>
      )}

      <form onSubmit={addUser} className="space-y-4 rounded-xl border border-line bg-soft/40 p-4">
        <p className="flex items-center gap-2 text-sm font-semibold text-ink">
          <UserPlus size={16} /> Add team member
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Username" hint="Lowercase letters, numbers, . _ -">
            <Input
              required
              placeholder="e.g. rohit"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
          </Field>
          <Field label="Full name">
            <Input
              required
              placeholder="e.g. Rohit Sharma"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
            />
          </Field>
          <Field label="Email (optional)">
            <Input
              type="email"
              placeholder="rohit@company.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </Field>
          <Field label="Role">
            <Select
              value={role}
              options={ROLE_OPTIONS}
              onChange={(e) => setRole(e.target.value as UserRole)}
            />
          </Field>
        </div>
        <Field label="Temporary password" hint="At least 8 characters. Share directly with the user.">
          <Input
            type="password"
            required
            minLength={8}
            placeholder="Min 8 characters"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </Field>
        <Button type="submit" busy={adding}>
          <UserPlus size={15} /> Create user
        </Button>
      </form>
    </Card>
  );
}
