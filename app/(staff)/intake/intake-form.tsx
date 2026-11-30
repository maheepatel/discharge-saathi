"use client";

import { useRouter } from "next/navigation";
import { useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Icon } from "@/app/components/icons";
import { Banner, Button, Card, cx } from "@/app/components/ui";

const SAMPLE =
  "Mrs Asha K., 28 years, LSCS on 2026-11-28 under spinal. Uneventful recovery. Discharge today. " +
  "Tab Paracetamol 500 mg TDS x 5 days. Tab Cefuroxime 500 mg BD x 5 days. Tab Iron 100 mg OD x 90 days. " +
  "Dressing change on day 3, suture removal on day 7. Come back if fever, foul-smelling discharge from the wound, " +
  "heavy bleeding or pain not settling. Review in Gynae OPD on 2026-12-07.";

// Vercel rejects request bodies over 4.5 MB; keep a margin.
const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
const PHOTO_MAX_SIDE = 2000;

type Method = "dictate" | "upload" | "excel";
type ApiError = { error?: string; details?: { path: string; message: string }[] };

const field = "mt-1.5 h-11 w-full rounded-xl border border-line bg-white px-3 transition focus:border-brand";
const FIELD_LABEL: Record<string, string> = {
  displayName: "Name",
  phone: "WhatsApp number",
  language: "Language",
  dischargeDate: "Discharge date",
  text: "Plan text",
  docLanguage: "Document language",
};

/** Shrinks a phone photo to ≤ 2000 px, JPEG, so it fits the upload limit. */
async function shrinkPhoto(file: File): Promise<Blob> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error("This photo format can't be opened here. Take the photo again as JPG, or upload a PDF.");
  }
  const scale = Math.min(1, PHOTO_MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.85));
  if (!blob) throw new Error("The photo could not be prepared. Try again.");
  return blob;
}

function formatSize(bytes: number): string {
  return bytes > 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function IntakeForm({ today }: { today: string }) {
  const router = useRouter();
  const [method, setMethod] = useState<Method>("dictate");
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const ids = { text: useId(), file: useId() };

  function explain(data: ApiError, fallback: string): string {
    const detail = data.details?.map((d) => `${FIELD_LABEL[d.path] ?? d.path}: ${d.message}`).join(" · ");
    return detail ? `${data.error ?? fallback} ${detail}` : (data.error ?? fallback);
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const form = new FormData(e.currentTarget);
    const patient = {
      displayName: String(form.get("displayName") ?? ""),
      phone: String(form.get("phone") ?? ""),
      language: String(form.get("language") ?? ""),
      dischargeDate: String(form.get("dischargeDate") ?? ""),
    };

    try {
      let res: Response;
      if (method === "dictate") {
        setPending("Reading the plan…");
        res = await fetch("/api/intake/dictation", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ ...patient, text }),
        });
      } else {
        if (!file) {
          setError("Choose a file or take a photo first.");
          return;
        }
        let body: Blob = file;
        let name = file.name;
        if (file.type.startsWith("image/")) {
          setPending("Preparing the photo…");
          body = await shrinkPhoto(file);
          name = "photo.jpg";
        }
        if (body.size > MAX_UPLOAD_BYTES) {
          setError(`This file is ${formatSize(body.size)}. The limit is 4 MB: export a smaller PDF or upload photos of the pages.`);
          return;
        }
        const upload = new FormData();
        for (const [k, v] of Object.entries(patient)) upload.append(k, v);
        upload.append("docLanguage", String(form.get("docLanguage") ?? "en-IN"));
        upload.append("file", body, name);
        setPending("Reading the document… this can take up to a minute");
        res = await fetch("/api/intake/upload", { method: "POST", body: upload });
      }

      const data = ((await res.json().catch(() => ({}))) ?? {}) as ApiError & { patientId?: string };
      if (!res.ok || !data.patientId) {
        setError(explain(data, "Could not create the draft."));
        return;
      }
      router.push(`/confirm/${data.patientId}`);
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : "Network problem. Check the connection and try again.");
    } finally {
      setPending(null);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <Card className="p-5">
        <StepTitle n={1} title="Patient" hint="Who the voice notes go to" />
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-medium">
            Name the family uses
            <input name="displayName" required maxLength={80} autoComplete="off" className={field} placeholder="Asha K." />
          </label>
          <label className="block text-sm font-medium">
            Family WhatsApp number
            <input name="phone" required inputMode="tel" autoComplete="off" maxLength={20} className={field} placeholder="98765 43210" />
          </label>
          <fieldset className="text-sm font-medium">
            <legend>Voice-note language</legend>
            <div className="mt-1.5 grid grid-cols-2 gap-2">
              <LangOption value="hi-IN" label="Hindi" script="हिंदी" defaultChecked />
              <LangOption value="ta-IN" label="Tamil" script="தமிழ்" />
            </div>
          </fieldset>
          <label className="block text-sm font-medium">
            Discharge date
            <input name="dischargeDate" type="date" required defaultValue={today} className={field} />
          </label>
        </div>
      </Card>

      <Card className="p-5">
        <StepTitle n={2} title="Discharge plan" hint="Pick how you have it" />
        <div role="tablist" aria-label="How to add the plan" className="mt-4 grid gap-2 sm:grid-cols-3">
          <MethodTab active={method === "dictate"} onClick={() => setMethod("dictate")} icon={<Icon.Mic />} title="Dictate or paste" sub="Wispr Flow or typed text" />
          <MethodTab active={method === "upload"} onClick={() => setMethod("upload")} icon={<Icon.Upload />} title="Upload" sub="PDF, Word or a photo" />
          <MethodTab active={false} disabled onClick={() => {}} icon={<Icon.Sheet />} title="Excel list" sub="Coming next" />
        </div>

        {method === "dictate" ? (
          <div className="mt-5">
            <div className="flex items-end justify-between">
              <label htmlFor={ids.text} className="text-sm font-medium">
                Summary or dictation
              </label>
              <button type="button" onClick={() => setText(SAMPLE)} className="text-sm font-semibold text-brand hover:underline">
                Use sample
              </button>
            </div>
            <textarea
              id={ids.text}
              required
              minLength={20}
              maxLength={30000}
              rows={8}
              value={text}
              onChange={(e) => setText(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-line bg-white p-3 leading-relaxed focus:border-brand"
              placeholder="Click here, then dictate with Wispr Flow…"
            />
            <p className="mt-1 text-right text-xs text-muted tabular-nums">{text.length.toLocaleString("en-IN")} / 30,000</p>
          </div>
        ) : (
          <div className="mt-5 grid gap-4 sm:grid-cols-[1fr_auto]">
            <label
              htmlFor={ids.file}
              className={cx(
                "flex min-h-36 cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed p-6 text-center transition",
                file ? "border-brand bg-teal-50/40" : "border-line hover:border-brand/50 hover:bg-paper/60",
              )}
            >
              <span className="grid size-11 place-items-center rounded-full bg-teal-50 text-brand">
                {file ? <Icon.File /> : <Icon.Upload />}
              </span>
              {file ? (
                <>
                  <span className="max-w-full truncate font-semibold">{file.name}</span>
                  <span className="text-xs text-muted">{formatSize(file.size)} · tap to change</span>
                </>
              ) : (
                <>
                  <span className="font-semibold">Choose a file or take a photo</span>
                  <span className="text-xs text-muted">PDF · Word · JPG / PNG · up to 4 MB (photos are shrunk)</span>
                </>
              )}
              <input
                ref={fileInput}
                id={ids.file}
                type="file"
                accept="application/pdf,.pdf,.docx,image/jpeg,image/png,image/webp"
                className="sr-only"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              />
            </label>
            <label className="block text-sm font-medium sm:w-48">
              Document is in
              <select name="docLanguage" defaultValue="en-IN" className={field}>
                <option value="en-IN">English</option>
                <option value="hi-IN">Hindi</option>
                <option value="ta-IN">Tamil</option>
              </select>
              <span className="mt-1.5 block text-xs font-normal text-muted">Helps read handwriting and Indian scripts</span>
            </label>
          </div>
        )}
      </Card>

      {error ? (
        <Banner tone="red" title="Couldn't create the draft">
          {error}
        </Banner>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending !== null} className="h-12 px-6">
          {pending ? (
            <>
              <span className="size-4 animate-spin rounded-full border-2 border-white/40 border-t-white" aria-hidden />
              {pending}
            </>
          ) : (
            <>
              Create draft <Icon.ChevronRight size={18} />
            </>
          )}
        </Button>
        <span className="flex items-center gap-1.5 text-sm text-muted">
          <Icon.Shield size={16} /> Nothing is sent to the family until a nurse approves
        </span>
      </div>
    </form>
  );
}

function StepTitle({ n, title, hint }: { n: number; title: string; hint: string }) {
  return (
    <div className="flex items-center gap-3">
      <span className="grid size-8 place-items-center rounded-full bg-brand text-sm font-bold text-white">{n}</span>
      <div>
        <h2 className="font-semibold">{title}</h2>
        <p className="text-xs text-muted">{hint}</p>
      </div>
    </div>
  );
}

function LangOption({ value, label, script, defaultChecked }: { value: string; label: string; script: string; defaultChecked?: boolean }) {
  return (
    <label className="flex h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-line bg-white px-3 font-medium transition has-[:checked]:border-brand has-[:checked]:bg-teal-50 has-[:checked]:text-brand">
      <input type="radio" name="language" value={value} defaultChecked={defaultChecked} required className="sr-only" />
      <span lang={value}>{script}</span>
      <span className="text-muted">· {label}</span>
    </label>
  );
}

function MethodTab({
  active,
  disabled,
  onClick,
  icon,
  title,
  sub,
}: {
  active: boolean;
  disabled?: boolean;
  onClick: () => void;
  icon: ReactNode;
  title: string;
  sub: string;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      disabled={disabled}
      onClick={onClick}
      className={cx(
        "flex items-center gap-3 rounded-xl border p-3 text-left transition",
        active ? "border-brand bg-teal-50 ring-1 ring-brand" : "border-line bg-white hover:-translate-y-px hover:border-ink/25",
        disabled && "cursor-not-allowed opacity-50 hover:translate-y-0",
      )}
    >
      <span className={cx("grid size-10 shrink-0 place-items-center rounded-lg", active ? "bg-brand text-white" : "bg-paper text-muted")}>
        {icon}
      </span>
      <span>
        <span className="block text-sm font-semibold">{title}</span>
        <span className="block text-xs text-muted">{sub}</span>
      </span>
    </button>
  );
}
