"use client";

import { useActionState, useState } from "react";
import { DEMO_LOGINS } from "@/lib/demo/logins";
import { signIn, type LoginState } from "./actions";

const initial: LoginState = { error: null };
const [DOCTOR, NURSE] = DEMO_LOGINS;

export function LoginForm({ demoMode = false, next }: { demoMode?: boolean; next: string }) {
  const [state, formAction, pending] = useActionState(signIn, initial);
  // Demo mode only (made-up patients, in-memory data): prefilled so judges can
  // sign in with one click. On the real database the form starts empty and no
  // password is shown: a public login there would expose real patient data.
  const [email, setEmail] = useState<string>(demoMode ? DOCTOR.email : "");
  const [password, setPassword] = useState<string>(demoMode ? DOCTOR.password : "");

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="next" value={next} />
      {demoMode ? (
      <div className="rounded-xl bg-amber-50 p-3 text-xs leading-relaxed ring-1 ring-inset ring-amber-flag/25">
        <p className="font-semibold text-amber-flag">Demo logins: not real emails or people</p>
        <p className="mt-1 text-ink">
          Filled in: <b>{DOCTOR.label}</b>. Just press Sign in.
        </p>
        <p className="text-ink">
          {NURSE.label}:{" "}
          <button
            type="button"
            className="font-mono text-brand underline underline-offset-2"
            onClick={() => {
              setEmail(NURSE.email);
              setPassword(NURSE.password);
            }}
          >
            {NURSE.email}
          </button>{" "}
          · <span className="font-mono">{NURSE.password}</span>
        </p>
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
      {state.error ? (
        <p role="alert" className="text-sm text-red-flag">
          {state.error}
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
