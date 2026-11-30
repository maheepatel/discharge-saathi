"use client";

import "./globals.css";

// Last-resort error page when the root layout itself fails.
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en-IN">
      <body className="min-h-dvh">
        <main className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center px-4">
          <h1 className="text-3xl font-bold">Something went wrong.</h1>
          <p className="mt-3 text-muted">Nothing was sent to any family. Please try again.</p>
          {error.digest ? <p className="mt-2 font-mono text-xs text-muted">Reference: {error.digest}</p> : null}
          <button
            type="button"
            onClick={reset}
            className="mt-6 h-11 w-fit rounded-lg bg-brand px-5 font-semibold text-white"
          >
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
