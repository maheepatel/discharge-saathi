"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { voiceSubmitAt } from "@/lib/intake/voice-submit";
import { WisprMic } from "./wispr-mic";
import { checklistStatus } from "@/lib/intake/summary-checklist";
import { Icon } from "@/app/components/icons";
import { goToLoginIfSignedOut } from "@/app/components/session";
import { Banner, Button, Card, Chip, LoadingOverlay, cx } from "@/app/components/ui";
import { LANGUAGE_INFO, LANGUAGES, type Language } from "@/lib/config/constants";
import { extractPatientDetails } from "@/lib/intake/patient-details";
import { demoExtractPlan } from "@/lib/ai/demo-extract";
import { ExcelImport } from "./excel-import";

// The demo dengue discharge (docs/DEMO_DICTATION.md). Every medicine has a
// morning / afternoon / night time, so each one gets a daily reminder.
const SAMPLE =
  "Discharge summary. Patient name Lakshmi Devi, WhatsApp 98765 43210, family speaks Kannada, 42 year old female, discharged today. " +
  "Admitted on 9 December with high grade fever for four days, body pain and headache. NS1 antigen positive, diagnosis dengue fever without warning signs. " +
  "Lowest platelet count 62,000 on day five, today platelets 1,20,000 and rising. Haematocrit stable at 38 percent. BP 110/70, afebrile for 48 hours. Discharged in stable condition. " +
  "Medicines: Tab Dolo 650, one tablet three times a day after food, for 5 days. " +
  "ORS, one packet in one litre of water, three times a day, for 5 days. " +
  "Tab Pantop 40, one tablet once daily in the morning before breakfast, for 5 days. " +
  "Tab Cetirizine 10 mg, one tablet at night, for 3 days. " +
  "Do not take painkillers like Brufen, Combiflam, Disprin or aspirin. Known allergy to sulfa drugs. No long-term illness. " +
  "Diet: at least 3 litres of fluids a day, water, coconut water, buttermilk, soups. Soft home food, rice, dal, khichdi, idli. Avoid oily, spicy and outside food. " +
  "Activity: rest at home for one week, no heavy work, can bathe normally from tomorrow. No wound, no dressing needed. " +
  "Warning signs, come back immediately or call 108: bleeding from gums or nose, black stools, vomiting again and again, severe stomach pain, very sleepy or confused, cold hands and feet, no urine for 6 hours. " +
  "Follow up in medicine OPD with Dr. Arvind Rao on 16 December 2026 with CBC and platelet count report.";

// Vercel rejects request bodies over 4.5 MB; keep a margin.
const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
const PHOTO_MAX_SIDE = 2000;

type Method = "dictate" | "upload" | "excel";
// Saying one of these at the end of the dictation submits it (hands-free).
const SUBMIT_DELAY_S = 2;
type Patient = { displayName: string; phone: string; language: Language; dischargeDate: string };
const autoRing = "border-brand/60 bg-teal-50/40";
type ApiError = { error?: string; details?: { path: string; message: string }[]; missing?: string[] };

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

export function IntakeForm({ today, wispr }: { today: string; wispr: boolean }) {
  const router = useRouter();
  const [method, setMethod] = useState<Method>("dictate");
  const [text, setText] = useState("");
  const [patient, setPatient] = useState<Patient>({ displayName: "", phone: "", language: "hi-IN", dischargeDate: today });
  // Fields the dictation filled; a nurse edit removes the tag and is never overwritten.
  const [autoFilled, setAutoFilled] = useState<ReadonlySet<keyof Patient>>(new Set());
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const [voiceSeen, setVoiceSeen] = useState(false);
  // Voice "create draft" waits 2 s with a Cancel, so a stray word never sends half a plan.
  const [submitIn, setSubmitIn] = useState<number | null>(null);
  useEffect(() => {
    if (submitIn === null) return;
    const t = setTimeout(() => {
      if (submitIn <= 1) {
        setSubmitIn(null);
        formRef.current?.requestSubmit();
      } else setSubmitIn(submitIn - 1);
    }, 1000);
    return () => clearTimeout(t);
  }, [submitIn]);
  const fileInput = useRef<HTMLInputElement>(null);
  const touched = useRef<Set<keyof Patient>>(new Set()); // edited by hand: never auto-filled again
  const ids = { text: useId(), file: useId() };
  const formRef = useRef<HTMLFormElement>(null);
  const voiceBox = useRef<HTMLTextAreaElement>(null);
  const [missing, setMissing] = useState<string[]>([]);

  // Voice first: the cursor waits in the dictation box, so the doctor just
  // holds the Wispr Flow key and speaks. No clicking into fields.
  useEffect(() => {
    if (method !== "dictate") return;
    voiceBox.current?.focus();
    // Coming back to the tab: the cursor returns to the voice box, never a field.
    const back = () => {
      const a = document.activeElement;
      if (!a || a === document.body) voiceBox.current?.focus();
    };
    window.addEventListener("focus", back);
    return () => window.removeEventListener("focus", back);
  }, [method]);
  const meds = method === "dictate" && text.length > 20 ? demoExtractPlan(text).medicines.map((m) => m.name) : [];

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

  // New text in the box (typed, pasted, Wispr desktop app or the in-page mic).
  // Ending with "create draft" / "submit" / "done" / "bas" submits by itself.
  function acceptText(v: string) {
    if (v.length - text.length > 25) setVoiceSeen(true);
    const at = voiceSubmitAt(v);
    if (at !== null && v.length > 40) {
      setText(v.slice(0, at).trimEnd());
      setSubmitIn(SUBMIT_DELAY_S);
      return;
    }
    if (submitIn !== null) setSubmitIn(null); // more speech: the doctor wasn't done
    setText(v);
  }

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
    setMissing([]);
    const form = new FormData(e.currentTarget);
    let opened = false;

    try {
      let res: Response;
      if (method === "dictate") {
        setPending("Reading the plan…");
        res = await fetch("/api/intake/dictation", {
          method: "POST",
          headers: { "content-type": "application/json" },
          // Only hand-edited fields are sent; everything else is read from the dictation.
          body: JSON.stringify({
            text,
            ...Object.fromEntries((Object.keys(patient) as (keyof Patient)[]).filter((k) => touched.current.has(k) || autoFilled.has(k)).map((k) => [k, patient[k]])),
          }),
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
        if (data.missing?.length) {
          setMissing(data.missing);
          voiceBox.current?.focus(); // say it, don't type it
        }
        return;
      }
      // Keep the loading screen up until the summary page opens.
      opened = true;
      setPending("Opening the discharge summary…");
      router.push(`/confirm/${data.patientId}`);
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : "Network problem. Check the connection and try again.");
    } finally {
      if (!opened) setPending(null);
    }
  }

  return (
    <form ref={formRef} onSubmit={onSubmit} className="space-y-5">
      <LoadingOverlay
        show={pending !== null}
        title={pending ?? ""}
        detail="AI is reading the plan and filling the discharge summary. Dictation usually takes about 5 seconds; a scanned document up to a minute."
      />
      <Card className="p-5">
        <StepTitle n={1} title="Discharge plan" hint="Dictate everything once, or upload the summary" />
        <div role="tablist" aria-label="How to add the plan" className="mt-4 grid gap-2 sm:grid-cols-3">
          <MethodTab active={method === "dictate"} onClick={() => setMethod("dictate")} icon={<Icon.Mic />} title="Dictate or paste" sub="Wispr Flow or typed text" />
          <MethodTab active={method === "upload"} onClick={() => setMethod("upload")} icon={<Icon.Upload />} title="Upload" sub="PDF, Word or a photo" />
          <MethodTab active={method === "excel"} onClick={() => setMethod("excel")} icon={<Icon.Sheet />} title="Excel list" sub="Many patients at once" />
        </div>

        {method === "dictate" ? (
          <div className="mt-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor={ids.text} className="flex items-center gap-2 font-semibold">
                <span className="relative grid size-9 place-items-center rounded-full bg-brand text-white">
                  <Icon.Mic size={18} />
                  {text.length === 0 ? <span className="absolute inset-0 animate-ping rounded-full bg-brand/40" aria-hidden /> : null}
                </span>
                Hold your Wispr Flow key and say everything
                {voiceSeen ? (
                  <span className="rounded-full bg-green-flag/10 px-2 py-0.5 text-xs font-semibold text-green-flag">🎙️ Voice dictation detected</span>
                ) : null}
              </label>
              <button type="button" onClick={() => setText(SAMPLE)} className="text-sm font-semibold text-brand hover:underline">
                Use demo summary
              </button>
            </div>
            {wispr ? (
              <WisprMic
                disabled={pending !== null}
                onText={(spoken) => {
                  acceptText(text ? `${text.trimEnd()} ${spoken}` : spoken);
                  voiceBox.current?.focus();
                }}
              />
            ) : null}
            <p className="rounded-xl bg-teal-50 px-4 py-3 text-sm text-ink ring-1 ring-inset ring-brand/20">
              🎙️ <b>{wispr ? "Speak with Wispr, or use the Wispr Flow app." : "Using Wispr Flow?"}</b> Say everything in one go: name, phone, language, discharge date, diagnosis, medicines, <b>long-term illnesses, allergies, food preference</b>, wound care, warning signs and follow-up. The checklist below ticks as you speak.
              Then end with <b>“create draft”</b> or <b>“submit”</b> (or a separate “Done.” / “Bas.”): it creates the draft after 2 seconds, with a Cancel.
            </p>
            <textarea
              ref={voiceBox}
              id={ids.text}
              required
              minLength={20}
              maxLength={30000}
              rows={9}
              value={text}
              // Wispr Flow (and phone voice typing) drops whole sentences in at once.
              onChange={(e) => acceptText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                  e.preventDefault();
                  formRef.current?.requestSubmit();
                }
              }}
              className={cx(
                "w-full rounded-2xl border-2 bg-white p-4 text-lg leading-relaxed transition focus:border-brand",
                missing.length ? "border-amber-flag" : "border-brand/30",
              )}
              placeholder="“Patient Asha K, WhatsApp 98765 43210, Hindi, discharged today. LSCS. Paracetamol 500 TDS five days…”"
            />
            {submitIn !== null ? (
              <div role="status" className="flex items-center justify-between gap-3 rounded-xl bg-brand px-4 py-3 text-sm font-semibold text-white">
                <span>Creating the draft in {submitIn} s…</span>
                <button type="button" onClick={() => setSubmitIn(null)} className="rounded-lg bg-white/20 px-3 py-1 hover:bg-white/30">
                  Cancel, keep speaking
                </button>
              </div>
            ) : null}
            <SummaryChecklist text={text} />
            <HeardStrip patient={patient} heard={autoFilled} meds={meds} missing={missing} labels={LANGUAGE_INFO} />
            <p className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
              <span>
                Finish by saying <b className="text-ink">“create draft”</b>, or press <kbd className="rounded border border-line bg-paper px-1.5 font-mono">Ctrl</kbd> +{" "}
                <kbd className="rounded border border-line bg-paper px-1.5 font-mono">Enter</kbd> when done · anything missed is read from your words
              </span>
              <span className="tabular-nums">{text.length.toLocaleString("en-IN")} / 30,000</span>
            </p>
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
        <details open className="group">
        <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2">
          <StepTitle n={2} title="Patient" hint={method === "dictate" ? "Fills itself as you speak: no clicking" : "Who the voice notes go to"} />
          {autoFilled.size > 0 ? (
            <Chip tone="brand" icon={<Icon.Sparkle size={14} />}>
              Filled from dictation · please check
            </Chip>
          ) : null}
        </summary>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-medium">
            <FieldLabel text="Name the family uses" auto={autoFilled.has("displayName")} />
            <input
              name="displayName"
              required={method !== "dictate"}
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
              required={method !== "dictate"}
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
              required={method !== "dictate"}
              value={patient.dischargeDate}
              onChange={(e) => setField("dischargeDate", e.target.value)}
              className={cx(field, autoFilled.has("dischargeDate") && autoRing)}
            />
          </label>
        </div>
        </details>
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

const HEARD_LABEL: Record<string, string> = { displayName: "Name", phone: "WhatsApp", language: "Language", dischargeDate: "Discharge" };

/** What the app heard so far, live, as the doctor speaks. */
function HeardStrip({
  patient,
  heard,
  meds,
  missing,
  labels,
}: {
  patient: Patient;
  heard: ReadonlySet<keyof Patient>;
  meds: string[];
  missing: string[];
  labels: typeof LANGUAGE_INFO;
}) {
  const value = (k: keyof Patient) =>
    k === "language" ? labels[patient.language].label : k === "phone" ? patient.phone.replace(/^\+91/, "+91 ") : patient[k];
  return (
    <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-paper p-2.5 text-xs" aria-live="polite">
      <span className="mr-1 font-semibold text-muted">Heard:</span>
      {(["displayName", "phone", "language", "dischargeDate"] as const).map((k) => {
        const ok = heard.has(k) || (k === "language" || k === "dischargeDate" ? true : Boolean(patient[k]));
        const isMissing = missing.includes(k);
        return (
          <span
            key={k}
            className={cx(
              "inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-semibold ring-1 ring-inset",
              isMissing ? "bg-amber-50 text-amber-flag ring-amber-flag/30" : ok && patient[k] ? "bg-white text-ink ring-line" : "bg-white/60 text-muted ring-line",
            )}
          >
            {isMissing ? <Icon.Mic size={12} /> : ok && patient[k] ? <Icon.Check size={12} className="text-green-flag" /> : null}
            {HEARD_LABEL[k]}
            {ok && patient[k] && !isMissing ? <span className="font-normal text-muted">{value(k)}</span> : isMissing ? <span className="font-normal">say it</span> : null}
          </span>
        );
      })}
      <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 font-semibold ring-1 ring-inset ring-line">
        <Icon.Pill size={12} className="text-brand" /> {meds.length ? `${meds.length} medicines · ${meds.slice(0, 3).join(", ")}${meds.length > 3 ? "…" : ""}` : "Medicines"}
      </span>
    </div>
  );
}

/** Live "did you say it?" checklist under the dictation box (doctor feedback: a complete summary). */
function SummaryChecklist({ text }: { text: string }) {
  const items = checklistStatus(text);
  const left = items.filter((i) => !i.done);
  return (
    <div className="rounded-2xl border border-line bg-white p-3">
      <p className="mb-2 flex items-center justify-between text-xs font-semibold tracking-wide text-muted uppercase">
        <span>Complete summary checklist</span>
        <span className={left.length ? "text-amber-flag" : "text-green-flag"}>{items.length - left.length} / {items.length} said</span>
      </p>
      <ul className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-4">
        {items.map((i) => (
          <li key={i.key} title={i.hint} className={cx("flex items-start gap-2 rounded-lg px-2 py-1.5 text-sm", i.done ? "bg-green-flag/5 text-ink" : "bg-paper text-muted")}>
            <span className={cx("mt-0.5 grid size-4 shrink-0 place-items-center rounded-full text-[10px] font-bold", i.done ? "bg-green-flag text-white" : "border border-line")}>{i.done ? "✓" : ""}</span>
            <span className="min-w-0">
              <span className="block leading-tight font-medium">{i.label}</span>
              {!i.done && text.length > 40 ? <span className="block text-xs leading-tight">Say: {i.hint}</span> : null}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
