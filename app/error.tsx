"use client";

// Shown when a page throws. The error message is never displayed: it may hold
// internal details. The digest lets us find the server log line.
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center px-4">
      <p className="text-sm font-semibold text-red-flag">Error</p>
      <h1 className="mt-2 text-3xl font-bold">Something went wrong.</h1>
      <p className="mt-3 text-muted">
        Nothing was sent to any family. Try again, and if it keeps happening, tell the ward lead.
      </p>
      {error.digest ? <p className="mt-2 font-mono text-xs text-muted">Reference: {error.digest}</p> : null}
      <button
        type="button"
        onClick={reset}
        className="mt-6 h-11 w-fit rounded-lg bg-brand px-5 font-semibold text-white hover:bg-brand-dark"
      >
        Try again
      </button>
    </main>
  );
}
