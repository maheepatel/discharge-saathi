"use client";

import type { CheckinDay } from "@/lib/checkins/schedule";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "@/app/components/icons";
import { goToLoginIfSignedOut } from "@/app/components/session";
import { Spinner } from "@/app/components/ui";

// Demo button: send the due check-in now. A real scheduler replaces it later.
export function CheckinButton({ patientId, day }: { patientId: string; day: CheckinDay }) {
  const router = useRouter();
  const [state, setState] = useState<"idle" | "sending" | "done" | "error">("idle");
  const [message, setMessage] = useState<string | null>(null);

  async function send() {
    setState("sending");
    setMessage(null);
    try {
      const res = await fetch(`/api/checkins/${patientId}/trigger`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ day }),
      });
      if (goToLoginIfSignedOut(res)) return;
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setState("error");
        setMessage(data.error ?? "Could not send.");
        return;
      }
      const data = (await res.json().catch(() => ({}))) as { delivered?: number };
      setMessage(data.delivered ? `Sent on WhatsApp${data.delivered > 1 ? ` to ${data.delivered}` : ""}` : "Saved; WhatsApp didn't deliver");
      setState("done");
      router.refresh();
    } catch {
      setState("error");
      setMessage("Network problem.");
    }
  }

  if (state === "done") {
    return (
      <span className="inline-flex h-9 flex-col items-end justify-center text-xs font-semibold text-green-flag">
        <span className="inline-flex items-center gap-1">
          <Icon.Check size={14} /> Day {day} sent
        </span>
        {message ? <span className="text-[11px] font-normal text-muted">{message}</span> : null}
      </span>
    );
  }
  return (
    <span className="flex flex-col items-end">
      <button
        type="button"
        onClick={send}
        title="Sends this day's voice check-in on WhatsApp to the mother and linked family"
        disabled={state === "sending"}
        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-brand/30 bg-teal-50 px-3 text-xs font-semibold whitespace-nowrap text-brand transition hover:-translate-y-px disabled:opacity-60"
      >
        {state === "sending" ? <Spinner className="size-3.5" /> : <Icon.Phone size={14} />} {state === "sending" ? "Sending…" : `Send day ${day}`}
      </button>
      {message ? <span className="mt-1 max-w-36 text-right text-[11px] text-red-flag">{message}</span> : null}
    </span>
  );
}
