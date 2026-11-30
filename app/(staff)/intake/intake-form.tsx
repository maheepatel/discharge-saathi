"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Icon } from "@/app/components/icons";
import { goToLoginIfSignedOut } from "@/app/components/session";
import { Banner, Button, Card, Chip, cx } from "@/app/components/ui";
import { LANGUAGE_INFO, LANGUAGES, type Language } from "@/lib/config/constants";
import { extractPatientDetails } from "@/lib/intake/patient-details";
import { ExcelImport } from "./excel-import";

const SAMPLE =
  "Patient name Asha K, WhatsApp 98765 43210, family speaks Hindi, discharged today. " +
  "28 years, LSCS on 2026-11-28 under spinal. Uneventful recovery. " +
  "Tab Paracetamol 500 mg TDS x 5 days. Tab Cefuroxime 500 mg BD x 5 days. Tab Iron 100 mg OD x 90 days. " +
  "Dressing change on day 3, suture removal on day 7. Come back if fever, foul-smelling discharge from the wound, " +
  "heavy bleeding or pain not settling. Review in Gynae OPD on 2026-12-07.";

// Vercel rejects request bodies over 4.5 MB; keep a margin.
const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
const PHOTO_MAX_SIDE = 2000;

type Method = "dictate" | "upload" | "excel";
type Patient = { displayName: string; phone: string; language: Language; dischargeDate: string };
const autoRing = "border-brand/60 bg-teal-50/40";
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
  const [patient, setPatient] = useState<Patient>({ displayName: "", phone: "", language: "hi-IN", dischargeDate: today });
  // Fields the dictation filled; a nurse edit removes the tag and is never overwritten.
  const [autoFilled, setAutoFilled] = useState<ReadonlySet<keyof Patient>>(new Set());
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const touched = useRef<Set<keyof Patient>>(new Set()); // edited by hand: never auto-filled again
  const ids = { text: useId(), file: useId() };

  // Fill patient fields from the dictation as the doctor speaks (debounced).
  useEffect(() => {
    if (method !== "dictate" || text.length < 10) return;
    const timer = setTimeout(() => {
      const found = extractPatientDetails(text, today);
      setPatient((prev) => {
        const next = { ...prev };
        for (const key of Object.keys(found) as (keyof Patient)[]) {
          const value = found[key];
          if (value && !touched.current.has(key)) (next as Record<keyof Patient, string>)[key] = value;
        }
        return next;
      });
      setAutoFilled(new Set((Object.keys(found) as (keyof Patient)[]).filter((k) => !touched.current.has(k))));
    }, 400);
    return () => clearTimeout(timer);
  }, [text, method, today]);

  function setField<K extends keyof Patient>(key: K, value: Patient[K]) {
    touched.current.add(key);
    setPatient((p) => ({ ...p, [key]: value }));
    setAutoFilled((s) => {
      const n = new Set(s);
      n.delete(key);
      return n;
    });
  }

  function explain(data: ApiError, fallback: string): string {
    const detail = data.details?.map((d) => `${FIELD_LABEL[d.path] ?? d.path}: ${d.message}`).join(" · ");
    return detail ? `${data.error ?? fallback} ${detail}` : (data.error ?? fallback);
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const form = new FormData(e.currentTarget);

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

      if (goToLoginIfSignedOut(res)) return;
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
        <StepTitle n={1} title="Discharge plan" hint="Dictate everything once, or upload the summary" />
        <div role="tablist" aria-label="How to add the plan" className="mt-4 grid gap-2 sm:grid-cols-3">
          <MethodTab active={method === "dictate"} onClick={() => setMethod("dictate")} icon={<Icon.Mic />} title="Dictate or paste" sub="Wispr Flow or typed text" />
          <MethodTab active={method === "upload"} onClick={() => setMethod("upload")} icon={<Icon.Upload />} title="Upload" sub="PDF, Word or a photo" />
          <MethodTab active={method === "excel"} onClick={() => setMethod("excel")} icon={<Icon.Sheet />} title="Excel list" sub="Many patients at once" />
        </div>

        {method === "dictate" ? (
          <div className="mt-5 space-y-3">
            <WisprHint />
            <div>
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
          </div>
        ) : method === "excel" ? (
          <ExcelImport />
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
                <option value="kn-IN">Kannada</option>
              </select>
              <span className="mt-1.5 block text-xs font-normal text-muted">Helps read handwriting and Indian scripts</span>
            </label>
          </div>
        )}
      </Card>

      {method !== "excel" ? (
        <>
      <Card className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <StepTitle n={2} title="Patient" hint="Who the voice notes go to" />
          {autoFilled.size > 0 ? (
            <Chip tone="brand" icon={<Icon.Sparkle size={14} />}>
              Filled from dictation · please check
            </Chip>
          ) : null}
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-medium">
            <FieldLabel text="Name the family uses" auto={autoFilled.has("displayName")} />
            <input
              name="displayName"
              required
              maxLength={80}
              autoComplete="off"
              value={patient.displayName}
              onChange={(e) => setField("displayName", e.target.value)}
              className={cx(field, autoFilled.has("displayName") && autoRing)}
              placeholder="Asha K."
            />
          </label>
          <label className="block text-sm font-medium">
            <FieldLabel text="Family WhatsApp number" auto={autoFilled.has("phone")} />
            <input
              name="phone"
              required
              inputMode="tel"
              autoComplete="off"
              maxLength={20}
              value={patient.phone}
              onChange={(e) => setField("phone", e.target.value)}
              className={cx(field, autoFilled.has("phone") && autoRing)}
              placeholder="98765 43210"
            />
          </label>
          <fieldset className="text-sm font-medium sm:col-span-2">
            <legend>
              <FieldLabel text="Voice-note language" auto={autoFilled.has("language")} />
            </legend>
            <div className="mt-1.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {LANGUAGES.map((l) => (
                <LangOption key={l} value={l} checked={patient.language === l} onSelect={() => setField("language", l)} />
              ))}
            </div>
          </fieldset>
          <label className="block text-sm font-medium">
            <FieldLabel text="Discharge date" auto={autoFilled.has("dischargeDate")} />
            <input
              name="dischargeDate"
              type="date"
              required
              value={patient.dischargeDate}
              onChange={(e) => setField("dischargeDate", e.target.value)}
              className={cx(field, autoFilled.has("dischargeDate") && autoRing)}
            />
          </label>
        </div>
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
        </>
      ) : null}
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

function LangOption({ value, checked, onSelect }: { value: Language; checked: boolean; onSelect: () => void }) {
  const info = LANGUAGE_INFO[value];
  return (
    <label
      className={cx(
        "flex h-11 cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-2 font-medium transition",
        checked ? "border-brand bg-teal-50 text-brand" : "border-line bg-white hover:border-ink/25",
      )}
    >
      <input type="radio" name="language" value={value} checked={checked} onChange={onSelect} className="sr-only" />
      <span lang={value}>{info.native}</span>
      {value !== "en-IN" ? <span className="hidden text-muted sm:inline">· {info.label}</span> : null}
    </label>
  );
}

function FieldLabel({ text, auto }: { text: string; auto: boolean }) {
  return (
    <span className="flex items-center gap-1.5">
      {text}
      {auto ? <span className="rounded bg-teal-50 px-1.5 text-[11px] font-semibold text-brand">from dictation</span> : null}
    </span>
  );
}

/** Wispr Flow is a desktop/phone dictation app: it types into whichever box has focus. */
function WisprHint() {
  return (
    <div className="flex gap-3 rounded-xl bg-paper p-3 text-sm">
      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-brand text-white">
        <Icon.Mic size={18} />
      </span>
      <div className="min-w-0">
        <p className="font-semibold">Dictate with Wispr Flow</p>
        <ol className="mt-1 space-y-0.5 text-muted">
          <li>1 · Click in the box below</li>
          <li>2 · Hold your Flow shortcut and speak</li>
          <li>3 · Say name, WhatsApp number, language, discharge date, then the plan</li>
        </ol>
        <p className="mt-1.5 truncate text-xs text-muted/90">
          e.g. “Patient Asha K, WhatsApp 98765 43210, Hindi, discharged today. Paracetamol 500 TDS 5 days…”
        </p>
      </div>
    </div>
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
