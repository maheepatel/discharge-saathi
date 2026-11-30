"use client";

import { useActionState } from "react";
import { signIn, signInDemo, type LoginState } from "./actions";

const initial: LoginState = { error: null };

export function LoginForm({ demoMode }: { demoMode: boolean }) {
  const [state, formAction, pending] = useActionState(signIn, initial);
  const [demoState, demoAction, demoPending] = useActionState(signInDemo, initial);
  const error = demoMode ? demoState.error : state.error;

  if (demoMode) {
    return (
      <form action={demoAction} className="space-y-4">
        <p className="rounded-lg border border-amber-flag/30 bg-amber-50 p-3 text-sm text-amber-flag">
          Demo mode: made-up patients only. No real data, no messages sent.
        </p>
        <button
          type="submit"
          disabled={demoPending}
          className="h-12 w-full rounded-lg bg-brand font-semibold text-white hover:bg-brand-dark disabled:opacity-60"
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
      <div>
        <label htmlFor="email" className="block text-sm font-medium">
          Work email
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          required
          className="mt-1 h-12 w-full rounded-lg border border-line bg-white px-3"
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
          required
          minLength={8}
          className="mt-1 h-12 w-full rounded-lg border border-line bg-white px-3"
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
        className="h-12 w-full rounded-lg bg-brand font-semibold text-white hover:bg-brand-dark disabled:opacity-60"
      >
        {pending ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}
