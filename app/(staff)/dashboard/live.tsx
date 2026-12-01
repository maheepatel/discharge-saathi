"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Icon } from "@/app/components/icons";
import { Spinner } from "@/app/components/ui";
import { goToLoginIfSignedOut } from "@/app/components/session";

/** Refreshes the dashboard every 5 s while visible; runs the escalation sweep every 30 s. */
export function AutoRefresh() {
  const router = useRouter();
  useEffect(() => {
    let ticks = 0;
    const timer = setInterval(async () => {
      if (document.visibilityState !== "visible") return;
      ticks += 1;
      if (ticks % 6 === 0) {
        const res = await fetch("/api/escalation/run", { method: "POST" }).catch(() => null);
        if (goToLoginIfSignedOut(res)) return;
      }
      router.refresh();
    }, 5000);
    return () => clearInterval(timer);
  }, [router]);
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-muted">
      <span className="size-2 animate-pulse rounded-full bg-green-flag" aria-hidden /> Live
    </span>
  );
}

export function CalledButton({ flagId }: { flagId: string }) {
  const router = useRouter();
  const [state, setState] = useState<"idle" | "saving" | "error">("idle");
  const [refreshing, startRefresh] = useTransition();
  const busy = state === "saving" || refreshing;
  return (
    <button
      type="button"
      disabled={busy}
      aria-busy={busy}
      title="You called the family: this moves the case off the red list"
      onClick={async () => {
        setState("saving");
        const res = await fetch(`/api/flags/${flagId}/called`, { method: "POST" }).catch(() => null);
        if (goToLoginIfSignedOut(res)) return;
        if (!res?.ok) return setState("error");
        // Keep the spinner until the card actually moves.
        startRefresh(() => {
          setState("idle");
          router.refresh();
        });
      }}
      className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-ink px-4 text-sm font-semibold whitespace-nowrap text-white transition hover:-translate-y-px disabled:opacity-60"
    >
      {busy ? <Spinner /> : <Icon.Phone size={16} />}
      {busy ? "Saving…" : state === "error" ? "Try again" : "Mark called"}
    </button>
  );
}

export function DemoTools({ patients, scenarios }: { patients: { id: string; name: string }[]; scenarios: { id: string; label: string }[] }) {
  const router = useRouter();
  const [patientId, setPatientId] = useState(patients[0]?.id ?? "");
  const [scenario, setScenario] = useState(scenarios[1]?.id ?? scenarios[0]?.id ?? "");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const select = "h-10 rounded-xl border border-line bg-white px-3 text-sm";

  async function simulate() {
    setBusy(true);
    setMsg(null);
    const res = await fetch("/api/demo/simulate-reply", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ patientId, scenario }),
    }).catch(() => null);
    if (goToLoginIfSignedOut(res)) return;
    const data = (await res?.json().catch(() => ({}))) as { level?: string; rules?: string[]; error?: string } | undefined;
    setBusy(false);
    if (!res?.ok) return setMsg(data?.error ?? "Could not simulate.");
    setMsg(`Result: ${data?.level?.toUpperCase()}${data?.rules?.length ? ` · ${data.rules.join(", ")}` : ""}`);
    router.refresh();
  }

  if (!patients.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-dashed border-amber-flag/40 bg-amber-50/40 p-3">
      <span className="mr-1 text-xs font-bold tracking-wide text-amber-flag uppercase">Demo tools</span>
      <select aria-label="Patient" value={patientId} onChange={(e) => setPatientId(e.target.value)} className={select}>
        {patients.map((p) => (
          <option key={p.id} value={p.id}>{p.name}</option>
        ))}
      </select>
      <select aria-label="Family reply" value={scenario} onChange={(e) => setScenario(e.target.value)} className={select}>
        {scenarios.map((s) => (
          <option key={s.id} value={s.id}>{s.label}</option>
        ))}
      </select>
      <button type="button" onClick={simulate} disabled={busy} className="h-10 rounded-xl bg-amber-flag px-4 text-sm font-semibold text-white disabled:opacity-60">
        {busy ? "Running…" : "Simulate family reply"}
      </button>
      {msg ? <span className="text-sm font-semibold">{msg}</span> : null}
    </div>
  );
}
