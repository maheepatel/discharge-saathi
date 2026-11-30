import { Spinner } from "@/app/components/ui";

// Shown instantly while any staff page loads, so a click never feels frozen.
export default function Loading() {
  return (
    <main className="space-y-6" aria-busy="true" aria-live="polite">
      <p className="mb-5 inline-flex items-center gap-2 text-sm font-semibold text-brand">
        <Spinner /> Loading…
      </p>
      <div className="animate-pulse space-y-3">
        <div className="h-8 w-56 rounded-lg bg-line" />
        <div className="h-24 rounded-2xl bg-line/70" />
        <div className="h-24 rounded-2xl bg-line/70" />
        <div className="h-24 rounded-2xl bg-line/50" />
      </div>
    </main>
  );
}
