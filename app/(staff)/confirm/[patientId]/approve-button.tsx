"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Icon } from "@/app/components/icons";
import { goToLoginIfSignedOut } from "@/app/components/session";
import { Button, Spinner } from "@/app/components/ui";

export function ApproveButton({ patientId }: { patientId: string }) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const busy = saving || refreshing;
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="flex flex-col items-end gap-1">
      <Button
        disabled={busy}
        aria-busy={busy}
        onClick={async () => {
          setSaving(true);
          setError(null);
          const res = await fetch(`/api/plans/${patientId}/approve`, { method: "POST" }).catch(() => null);
          if (goToLoginIfSignedOut(res)) return;
          if (!res?.ok) {
            setSaving(false);
            const d = (await res?.json().catch(() => ({}))) as { error?: string } | undefined;
            return setError(d?.error ?? "Could not approve.");
          }
          // Spinner stays until the page shows the approved state.
          startRefresh(() => {
            setSaving(false);
            router.refresh();
          });
        }}
      >
        {busy ? <Spinner /> : <Icon.CheckCircle size={18} />} {busy ? "Approving…" : "Approve plan"}
      </Button>
      <span className="max-w-64 text-right text-xs text-muted">Checked the medicines? Approving unlocks the WhatsApp card. Nothing is sent yet.</span>
      {error ? <span className="text-xs text-red-flag">{error}</span> : null}
    </span>
  );
}
