"use client";

import { useActionState } from "react";
import { signIn, signInDemo, type LoginState } from "./actions";

const initial: LoginState = { error: null };

export function LoginForm({ demoMode, next }: { demoMode: boolean; next: string }) {
  const [state, formAction, pending] = useActionState(signIn, initial);
  const [demoState, demoAction, demoPending] = useActionState(signInDemo, initial);
  const error = demoMode ? demoState.error : state.error;

  if (demoMode) {
    return (
      <form action={demoAction} className="space-y-4">
        <input type="hidden" name="next" value={next} />
        <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-flag ring-1 ring-inset ring-amber-flag/25">
          Demo mode: made-up patients only. No real data, no messages sent.
        </p>
        <button
          type="submit"
          disabled={demoPending}
          className="h-12 w-full rounded-xl bg-brand font-semibold text-white transition hover:-translate-y-px hover:bg-brand-dark active:translate-y-px disabled:opacity-60"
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
