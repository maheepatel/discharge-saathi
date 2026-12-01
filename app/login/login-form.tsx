"use client";

import { useActionState, useState } from "react";
import { signIn, signInDemo, type LoginState } from "./actions";

const initial: LoginState = { error: null };

// Public demo accounts for judges on the live site (set in the deploy's env).
// These hold demo data only; never real patients.
const demoAccounts = [
  { label: "demo doctor", email: process.env.NEXT_PUBLIC_DEMO_DOCTOR_EMAIL ?? "", password: process.env.NEXT_PUBLIC_DEMO_DOCTOR_PASSWORD ?? "" },
  { label: "demo nurse", email: process.env.NEXT_PUBLIC_DEMO_NURSE_EMAIL ?? "", password: process.env.NEXT_PUBLIC_DEMO_NURSE_PASSWORD ?? "" },
].filter((a) => a.email && a.password);

export function LoginForm({ demoMode, next }: { demoMode: boolean; next: string }) {
  const [state, formAction, pending] = useActionState(signIn, initial);
  // Prefilled with the demo doctor so judges can sign in with one click.
  const [email, setEmail] = useState(demoAccounts[0]?.email ?? "");
  const [password, setPassword] = useState(demoAccounts[0]?.password ?? "");
  const [demoState, demoAction, demoPending] = useActionState(signInDemo, initial);
  const error = demoMode ? demoState.error : state.error;

  if (demoMode) {
    return (
      <form action={demoAction} className="space-y-4">
        <input type="hidden" name="next" value={next} />
        <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-flag ring-1 ring-inset ring-amber-flag/25">
          <b>Demo for judges:</b> no password needed. Made-up patients only; no real data, no messages sent. The doctor can do everything; the nurse
          sees the dashboard and handles red cases.
        </p>
        <button
          type="submit"
          name="role"
          value="admin"
          disabled={demoPending}
          className="h-12 w-full rounded-xl bg-brand font-semibold text-white transition hover:-translate-y-px hover:bg-brand-dark active:translate-y-px disabled:opacity-60"
        >
          {demoPending ? "Signing in…" : "Continue as demo doctor (admin)"}
        </button>
        <button
          type="submit"
          name="role"
          value="nurse"
          disabled={demoPending}
          className="h-12 w-full rounded-xl border border-brand/40 bg-white font-semibold text-brand transition hover:-translate-y-px active:translate-y-px disabled:opacity-60"
        >
          {demoPending ? "Signing in…" : "Continue as demo nurse"}
        </button>
        {error ? (
          <p role="alert" className="text-sm text-red-flag">
            {error}
          </p>
        ) : null}
      </form>
    );
  }

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="next" value={next} />
      {demoAccounts.length ? (
        <div className="rounded-xl bg-amber-50 p-3 text-sm ring-1 ring-inset ring-amber-flag/25">
          <p className="font-semibold text-amber-flag">Demo accounts for judges: already filled in, just press Sign in</p>
          <p className="mt-0.5 text-xs text-muted">Demo hospital with made-up patients only. Not real people or real emails.</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {demoAccounts.map((a) => (
              <button
                key={a.label}
                type="button"
                onClick={() => {
                  setEmail(a.email);
                  setPassword(a.password);
                }}
                className="rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-brand ring-1 ring-brand/30"
              >
                Use {a.label}
              </button>
            ))}
          </div>
        </div>
      ) : null}
      <div>
        <label htmlFor="email" className="block text-sm font-medium">
          Work email
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          className="mt-1 h-12 w-full rounded-xl border border-line bg-white px-3 focus:border-brand"
        />
      </div>
      <div>
        <label htmlFor="password" className="block text-sm font-medium">
          Password
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          minLength={8}
          className="mt-1 h-12 w-full rounded-xl border border-line bg-white px-3 focus:border-brand"
        />
      </div>
      {error ? (
        <p role="alert" className="text-sm text-red-flag">
          {error}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={pending}
        className="h-12 w-full rounded-xl bg-brand font-semibold text-white transition hover:-translate-y-px hover:bg-brand-dark active:translate-y-px disabled:opacity-60"
      >
        {pending ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}
