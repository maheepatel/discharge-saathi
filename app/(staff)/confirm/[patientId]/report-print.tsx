"use client";

import { useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useState, useTransition, type ReactNode } from "react";
import { Icon } from "@/app/components/icons";
import { goToLoginIfSignedOut } from "@/app/components/session";
import { Button, LoadingOverlay, Spinner } from "@/app/components/ui";
import { LANGUAGE_INFO, type Language } from "@/lib/config/constants";

// One paper for the family: the approved discharge report carries the WhatsApp
// QR. Approve -> code + QR -> print, in one click. Printing again makes a new
// code (only its hash is stored, so an old code can't be shown again).

type FamilyCard = {
  code: string;
  expiresAt: string;
  qr: string;
  whatsapp: string;
  language: Language;
};

type Ctx = {
  card: FamilyCard | null;
  busy: string | null;
  error: string | null;
  /** Approve first when needed, then issue the code and print. */
  run: (opts: { approve: boolean; confirmedWarnings?: boolean }) => Promise<void>;
};

const PrintCtx = createContext<Ctx | null>(null);
export const usePrint = () => {
  const c = useContext(PrintCtx);
  if (!c) throw new Error("ReportPrintProvider missing");
  return c;
};

async function post(url: string, body?: unknown): Promise<{ ok: true; data: unknown } | { ok: false; error: string } | null> {
  const res = await fetch(url, body === undefined ? { method: "POST" } : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
  if (goToLoginIfSignedOut(res)) return null;
  const data = (await res?.json().catch(() => ({}))) as { error?: string } | undefined;
  if (!res?.ok) return { ok: false, error: data?.error ?? "Something went wrong. Try again." };
  return { ok: true, data };
}

export function ReportPrintProvider({ patientId, children }: { patientId: string; children: ReactNode }) {
  const router = useRouter();
  const [card, setCard] = useState<FamilyCard | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [printWhenReady, setPrintWhenReady] = useState(false);
  const [, startRefresh] = useTransition();

  async function run({ approve, confirmedWarnings = false }: { approve: boolean; confirmedWarnings?: boolean }) {
    setError(null);
    if (approve) {
      setBusy("Approving the plan…");
      const r = await post(`/api/plans/${patientId}/approve`, { confirmedWarnings });
      if (!r) return;
      if (!r.ok) return (setBusy(null), setError(r.error));
    }
    setBusy("Adding the WhatsApp QR to the report…");
    const r = await post(`/api/patients/${patientId}/card`);
    if (!r) return;
    if (!r.ok) {
      setBusy(null);
      setError(approve ? `Plan approved, but the QR failed: ${r.error}` : r.error);
      if (approve) startRefresh(() => router.refresh());
      return;
    }
    setCard(r.data as FamilyCard);
    setPrintWhenReady(true);
    // The approved view (with the QR block) renders after this refresh.
    startRefresh(() => {
      setBusy(null);
      router.refresh();
    });
  }

  return (
    <PrintCtx.Provider value={{ card, busy, error, run }}>
      <LoadingOverlay show={busy !== null} title={busy ?? ""} detail="The print window opens by itself." />
      {children}
      {printWhenReady && card ? <AutoPrint onDone={() => setPrintWhenReady(false)} /> : null}
    </PrintCtx.Provider>
  );
}

function AutoPrint({ onDone }: { onDone: () => void }) {
  useEffect(() => {
    // Wait for the QR image to paint before opening the print dialog.
    const id = window.setTimeout(() => {
      if (document.querySelector("[data-family-qr]")) window.print();
      onDone();
    }, 400);
    return () => window.clearTimeout(id);
  }, [onDone]);
  return null;
}

/** Draft view: one button approves, makes the QR and prints the report. */
export function ApproveAndPrintButton({ doseWarnings = 0 }: { doseWarnings?: number }) {
  const { busy, error, run } = usePrint();
  const approve = () => {
    // Dose-guard found something: the nurse confirms it was checked before anything is approved.
    if (doseWarnings > 0 && !window.confirm(`The dose check flagged ${doseWarnings} medicine line${doseWarnings === 1 ? "" : "s"}. Have you checked ${doseWarnings === 1 ? "it" : "them"} with the doctor?`)) return;
    void run({ approve: true, confirmedWarnings: doseWarnings > 0 });
  };
  return (
    <span className="flex flex-col items-end gap-1 print:hidden">
      <Button disabled={busy !== null} aria-busy={busy !== null} onClick={approve}>
        {busy ? <Spinner /> : <Icon.CheckCircle size={18} />} {busy ? "Working…" : "Approve & print report"}
      </Button>
      <span className="max-w-72 text-right text-xs text-muted">
        Checked the medicines? This approves the plan and prints one report with the family&apos;s WhatsApp QR. Nothing is sent yet.
      </span>
      {error ? <span className="max-w-72 text-right text-xs text-red-flag">{error}</span> : null}
    </span>
  );
}

/** Approved view: print again (makes a fresh QR code). */
export function PrintReportButton() {
  const { card, busy, error, run } = usePrint();
  return (
    <span className="flex flex-col items-end gap-1 print:hidden">
      <span className="flex flex-wrap justify-end gap-2">
        {card ? (
          <Button kind="secondary" onClick={() => window.print()}>
            <Icon.File size={18} /> Print again
          </Button>
        ) : null}
        <Button disabled={busy !== null} onClick={() => run({ approve: false })}>
          {busy ? <Spinner /> : <Icon.File size={18} />} {card ? "New QR + print" : "Print report with QR"}
        </Button>
      </span>
      <span className="max-w-72 text-right text-xs text-muted">
        {card
          ? "New QR + print makes a new code; an earlier unscanned QR stops working."
          : "Adds a one-time WhatsApp QR to the report, then prints it. A new print makes a new code."}
      </span>
      {error ? <span className="max-w-72 text-right text-xs text-red-flag">{error}</span> : null}
    </span>
  );
}

const fmt = (iso: string) =>
  new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }).format(new Date(iso));
const phone = (e164: string) => e164.replace(/^\+91(\d{5})(\d{5})$/, "+91 $1 $2");

/** The QR block printed inside the report. Hidden until a code exists. */
export function ReportQr() {
  const { card } = usePrint();
  if (!card) {
    return (
      <div className="border-t border-line px-5 py-4 text-sm text-muted sm:px-6 print:hidden">
        <p className="flex items-center gap-2">
          <Icon.Phone size={16} /> The family&apos;s WhatsApp QR appears here when you print the report.
        </p>
      </div>
    );
  }
  return (
    <div data-family-qr className="grid grid-cols-[auto_1fr] items-center gap-4 border-t-2 border-ink/80 px-5 py-4 break-inside-avoid sm:px-6">
      {/* eslint-disable-next-line @next/next/no-img-element -- data URL drawn on our server */}
      <img src={card.qr} alt="QR code to start WhatsApp follow-up" width={132} height={132} className="rounded-lg ring-1 ring-line" />
      <div className="text-sm">
        <p className="font-bold">WhatsApp follow-up for the family</p>
        <p className="mt-1">1. Scan with the phone camera · 2. WhatsApp opens with the code typed · 3. Tap Send</p>
        <p className="mt-2 text-xs text-muted">No camera? WhatsApp this to {phone(card.whatsapp)}</p>
        <p className="font-mono text-xl font-bold tracking-[0.2em]">START {card.code}</p>
        <p className="mt-1 text-xs text-muted">
          Voice notes in <span lang={card.language}>{LANGUAGE_INFO[card.language].native}</span> · Code works once, until {fmt(card.expiresAt)} · PM-JAY
          help 14555 · The hospital never asks for OTP, money or Aadhaar on WhatsApp.
        </p>
      </div>
    </div>
  );
}
