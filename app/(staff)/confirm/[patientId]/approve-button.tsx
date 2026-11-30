"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "@/app/components/icons";
import { goToLoginIfSignedOut } from "@/app/components/session";
import { Button } from "@/app/components/ui";

export function ApproveButton({ patientId }: { patientId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="flex flex-col items-end gap-1">
      <Button
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError(null);
          const res = await fetch(`/api/plans/${patientId}/approve`, { method: "POST" }).catch(() => null);
          if (goToLoginIfSignedOut(res)) return;
          setBusy(false);
          if (!res?.ok) {
            const d = (await res?.json().catch(() => ({}))) as { error?: string } | undefined;
            return setError(d?.error ?? "Could not approve.");
          }
          router.refresh();
        }}
      >
        <Icon.CheckCircle size={18} /> {busy ? "Approving…" : "Approve plan"}
      </Button>
      {error ? <span className="text-xs text-red-flag">{error}</span> : null}
    </span>
  );
}
