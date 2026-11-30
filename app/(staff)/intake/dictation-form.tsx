"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

const SAMPLE =
  "Mrs Asha K., 28 years, LSCS on 2026-11-28 under spinal. Uneventful recovery. Discharge today. " +
  "Tab Paracetamol 500 mg TDS x 5 days. Tab Cefuroxime 500 mg BD x 5 days. Tab Iron 100 mg OD x 90 days. " +
  "Dressing change on day 3, suture removal on day 7. Come back if fever, foul-smelling discharge from the wound, " +
  "heavy bleeding or pain not settling. Review in Gynae OPD on 2026-12-07.";

const field = "mt-1 h-11 w-full rounded-lg border border-line bg-white px-3";

export function DictationForm({ today }: { today: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [text, setText] = useState("");

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setPending(true);
    const form = new FormData(e.currentTarget);
    try {
      const res = await fetch("/api/intake/dictation", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          displayName: form.get("displayName"),
          phone: form.get("phone"),
          language: form.get("language"),
          dischargeDate: form.get("dischargeDate"),
          text,
        }),
      });
      const body: unknown = await res.json().catch(() => null);
      const data = (body ?? {}) as {
        patientId?: string;
        error?: string;
        requestId?: string;
        details?: { path: string; message: string }[];
      };
      if (!res.ok || !data.patientId) {
        const detail = data.details?.map((d) => `${d.path}: ${d.message}`).join("; ");
        setError(`${data.error ?? "Could not create the draft."}${detail ? ` (${detail})` : ""}`);
        return;
      }
      router.push(`/confirm/${data.patientId}`);
    } catch {
      setError("Network problem. Check the connection and try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="mt-6 space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm font-medium">
          Patient name (as the family knows her)
          <input name="displayName" required maxLength={80} className={field} />
        </label>
        <label className="block text-sm font-medium">
          Family WhatsApp number
          <input name="phone" required inputMode="tel" placeholder="98765 43210" maxLength={20} className={field} />
        </label>
        <label className="block text-sm font-medium">
          Language for voice notes
          <select name="language" required className={field} defaultValue="hi-IN">
            <option value="hi-IN">Hindi</option>
            <option value="ta-IN">Tamil</option>
          </select>
        </label>
        <label className="block text-sm font-medium">
          Discharge date
          <input name="dischargeDate" type="date" required defaultValue={today} className={field} />
        </label>
      </div>
      <div>
        <div className="flex items-end justify-between">
          <label htmlFor="text" className="text-sm font-medium">
            Discharge summary or dictation
          </label>
          <button type="button" onClick={() => setText(SAMPLE)} className="text-sm font-medium text-brand underline">
            Use sample text
          </button>
        </div>
        <textarea
          id="text"
          required
          minLength={20}
          maxLength={30000}
          rows={10}
          value={text}
          onChange={(e) => setText(e.target.value)}
          className="mt-1 w-full rounded-lg border border-line bg-white p-3 leading-relaxed"
          placeholder="Click here and dictate with Wispr Flow…"
        />
      </div>
      {error ? (
        <p role="alert" className="rounded-lg border border-red-flag/30 bg-red-50 p-3 text-sm text-red-flag">
          {error}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={pending}
        className="h-12 rounded-lg bg-brand px-6 font-semibold text-white hover:bg-brand-dark disabled:opacity-60"
      >
        {pending ? "Reading the plan…" : "Create draft for review"}
      </button>
    </form>
  );
}
