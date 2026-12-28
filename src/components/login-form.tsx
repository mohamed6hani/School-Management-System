"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { signIn } from "@/lib/auth-client";

const DEMO_ACCOUNTS = [
  { email: "director@core.academy", label: "Director" },
  { email: "principal@core.academy", label: "Principal" },
  { email: "admin@core.academy", label: "Administrator" },
  { email: "prof.selim@core.academy", label: "Professor" },
  { email: "k.fathy@core.academy", label: "Teacher" },
  { email: "parent.khaled@core.academy", label: "Parent" },
  { email: "student1@core.academy", label: "Student" },
];

export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);

    const { error } = await signIn.email({ email, password });

    if (error) {
      // Stay vague about *credential* failures — never reveal whether an
      // address exists. But a configuration or server fault is not a rejected
      // password, and reporting it as one sends you hunting for a typo that
      // isn't there (an INVALID_ORIGIN 403 once cost exactly that). So those
      // surface honestly, with the status code to search for.
      const isCredentialFailure = error.status === 401 || error.status === 400;

      setError(
        isCredentialFailure
          ? "Those credentials did not match an account."
          : `Sign-in could not be completed (${error.status}${
              error.code ? ` ${error.code}` : ""
            }). This is a server or configuration problem, not your password — check the server log.`,
      );
      setBusy(false);
      return;
    }

    router.push("/dashboard");
    router.refresh();
  }

  return (
    <div className="w-full max-w-sm">
      <form onSubmit={handleSubmit} className="card space-y-4 p-6">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Sign in</h1>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
            Accounts are issued by the school. There is no public sign-up.
          </p>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="email" className="label">
            School email
          </label>
          <input
            id="email"
            type="email"
            required
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="input"
            placeholder="name@core.academy"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="password" className="label">
            Password
          </label>
          <input
            id="password"
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="input"
            placeholder="••••••••"
          />
        </div>

        {error && (
          <p
            role="alert"
            className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:bg-rose-500/10 dark:text-rose-300"
          >
            {error}
          </p>
        )}

        <button type="submit" disabled={busy} className="btn-primary w-full">
          {busy ? "Signing in…" : "Sign in"}
        </button>
      </form>

      <div className="card mt-4 p-4">
        <p className="label">Demo accounts</p>
        <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">
          Tap to fill the email, then enter your <code>SEED_PASSWORD</code> from{" "}
          <code>.env</code>.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {DEMO_ACCOUNTS.map((a) => (
            <button
              key={a.email}
              type="button"
              onClick={() => setEmail(a.email)}
              className="rounded-lg border border-zinc-300 px-2.5 py-1 text-xs transition hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
            >
              {a.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
