"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { goToLoginIfSignedOut } from "@/app/components/session";
import { Banner, Button, Spinner } from "@/app/components/ui";

type Form = { name: string; city: string; address: string; wardPhoneE164: string; whatsappE164: string };
const input = "mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-sm transition focus:border-brand disabled:bg-paper";

const FIELDS: { key: keyof Form; label: string; hint?: string }[] = [
  { key: "name", label: "Hospital or clinic name" },
  { key: "city", label: "City" },
  { key: "address", label: "Address" },
  { key: "wardPhoneE164", label: "Ward phone (gets red alerts by SMS)", hint: "+91 and 10 digits, no spaces" },
  { key: "whatsappE164", label: "WhatsApp number on QR cards", hint: "The number families message. +91 and 10 digits" },
];

export function HospitalForm({ initial, canEdit }: { initial: Form; canEdit: boolean }) {
  const router = useRouter();
  const [f, setF] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const res = await fetch("/api/hospital", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(f) }).catch(() => null);
    if (goToLoginIfSignedOut(res)) return;
    const data = (await res?.json().catch(() => null)) as { error?: string } | null;
    setBusy(false);
    if (!res?.ok) return setMsg({ ok: false, text: data?.error ?? "Could not save. Try again." });
    setMsg({ ok: true, text: "Saved. New reports and messages use these details." });
    router.refresh();
  }

  return (
    <form onSubmit={save} className="space-y-4">
      {FIELDS.map((x) => (
        <label key={x.key} className="block text-sm font-semibold">
          {x.label}
          <input className={input} value={f[x.key]} disabled={!canEdit || busy} onChange={(e) => setF({ ...f, [x.key]: e.target.value })} placeholder={x.hint} required={x.key === "name"} />
        </label>
      ))}
      {msg ? <Banner tone={msg.ok ? "brand" : "red"} title={msg.text} /> : null}
      {canEdit ? (
        <Button type="submit" disabled={busy}>
          {busy ? <Spinner /> : null} Save settings
        </Button>
      ) : null}
    </form>
  );
}
