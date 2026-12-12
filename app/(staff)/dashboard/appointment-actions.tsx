"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { goToLoginIfSignedOut } from "@/app/components/session";
import { Spinner } from "@/app/components/ui";

type Next = "confirmed" | "done" | "cancelled" | "no_show";
const LABEL: Record<Next, string> = { confirmed: "Confirm", done: "Seen", no_show: "No-show", cancelled: "Cancel" };

/** Staff buttons for one booked visit. Shows only the moves that make sense. */
export function AppointmentActions({ id, status }: { id: string; status: "booked" | "confirmed" }) {
  const router = useRouter();
  const [busy, setBusy] = useState<Next | null>(null);
  const [error, setError] = useState(false);
  const [, startRefresh] = useTransition();
  const moves: Next[] = status === "booked" ? ["confirmed", "cancelled"] : ["done", "no_show", "cancelled"];
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {moves.map((m) => (
        <button
          key={m}
          type="button"
          disabled={busy !== null}
          onClick={async () => {
            setBusy(m);
            setError(false);
            const res = await fetch(`/api/appointments/${id}`, {
              method: "PATCH",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ status: m }),
            }).catch(() => null);
            if (goToLoginIfSignedOut(res)) return;
            if (!res?.ok) {
              setBusy(null);
              setError(true);
              return;
            }
            startRefresh(() => {
              setBusy(null);
              router.refresh();
            });
          }}
          className={
            m === "cancelled" || m === "no_show"
              ? "inline-flex h-8 items-center gap-1 rounded-lg border border-line bg-white px-2.5 text-xs font-semibold text-muted transition hover:text-ink disabled:opacity-60"
              : "inline-flex h-8 items-center gap-1 rounded-lg bg-ink px-2.5 text-xs font-semibold text-white transition hover:-translate-y-px disabled:opacity-60"
          }
        >
          {busy === m ? <Spinner /> : null}
          {LABEL[m]}
        </button>
      ))}
      {error ? <span className="text-xs text-red-flag">Try again</span> : null}
    </div>
  );
}
