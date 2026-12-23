"use client";
import { Lock } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Button, Field, Input } from "@/components/ui";

function LoginForm() {
  const params = useSearchParams();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ username: username.trim(), password }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setError(json?.error ?? "Invalid username or password");
        setBusy(false);
        return;
      }
      const next = params.get("next");
      const target = next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
      window.location.href = target;
    } catch {
      setError("Could not reach the server. Try again.");
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-dvh items-center justify-center bg-[#f4f6f4] px-4 py-10">
      <div className="w-full max-w-sm rounded-2xl border border-line bg-white p-6 shadow-sm sm:p-8">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3 flex items-center gap-2.5 text-xl font-semibold tracking-tight text-forest">
            <svg viewBox="0 0 32 32" className="size-8" aria-hidden>
              <rect width="32" height="32" rx="8" fill="#2f9169" />
              <path d="M8 9h16M11 16h10M14 23h4" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
            </svg>
            TalentOS
          </div>
          <h1 className="text-lg font-semibold text-ink">Sign in to your workspace</h1>
          <p className="mt-1 text-sm text-muted">Enter the credentials provided by your admin.</p>
        </div>

        <form onSubmit={onSubmit} className="space-y-4">
          <Field label="Username">
            <Input
              type="text"
              name="username"
              autoComplete="username"
              autoFocus
              required
              placeholder="e.g. chaudhary"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
          </Field>
          <Field label="Password">
            <Input
              type="password"
              name="password"
              autoComplete="current-password"
              required
              placeholder="Enter password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>

          {error && (
            <div role="alert" className="rounded-lg border border-rose/30 bg-rose/10 px-3 py-2 text-sm text-rose">
              {error}
            </div>
          )}

          <Button type="submit" busy={busy} className="w-full justify-center">
            <Lock size={15} /> Sign in
          </Button>
        </form>

        <p className="mt-5 text-center text-xs text-muted">
          Private workspace &middot; Accounts are managed by the Admin.
        </p>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
