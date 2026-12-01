"use client";

import { useState } from "react";
import { Icon } from "@/app/components/icons";
import { goToLoginIfSignedOut } from "@/app/components/session";
import { Banner, Button, LoadingOverlay, Spinner } from "@/app/components/ui";
import { LANGUAGE_INFO, type Language } from "@/lib/config/constants";

type Card = {
  code: string;
  expiresAt: string;
  startUrl: string;
  qr: string;
  hospitalName: string;
  whatsapp: string;
  language: Language;
  followUpDate: string | null;
};

const fmt = (iso: string) =>
  new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }).format(new Date(iso));
const phone = (e164: string) => e164.replace(/^\+91(\d{5})(\d{5})$/, "+91 $1 $2");

export function CardSheet({ patientId }: { patientId: string }) {
  const [card, setCard] = useState<Card | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function generate() {
    setBusy(true);
    setError(null);
    const res = await fetch(`/api/patients/${patientId}/card`, { method: "POST" }).catch(() => null);
    if (goToLoginIfSignedOut(res)) return;
    const data = (await res?.json().catch(() => ({}))) as Partial<Card> & { error?: string };
    setBusy(false);
    if (!res?.ok || !data.code) return setError(data?.error ?? "Could not create the card.");
    setCard(data as Card);
  }

  return (
    <div className="space-y-4">
      <LoadingOverlay show={busy} title="Creating the discharge card…" detail="Making a one-time code and the WhatsApp QR for the family." />
      <div className="flex flex-wrap items-center gap-3 print:hidden">
        <Button onClick={generate} disabled={busy}>
          {busy ? (
            <>
              <Spinner /> Creating…
            </>
          ) : card ? "New code (voids the old one)" : "Create card"}
        </Button>
        {!card ? <span className="text-sm text-muted">Makes a one-time QR code. The family scans it, WhatsApp opens with the code typed, they tap Send.</span> : null}
        {card ? (
          <Button kind="secondary" onClick={() => window.print()}>
            Print
          </Button>
        ) : null}
        <span className="flex items-center gap-1.5 text-sm text-muted">
          <Icon.Shield size={16} /> No name or plan on the card, in case it is lost
        </span>
      </div>
      {error ? <Banner tone="red" title="Couldn't create the card">{error}</Banner> : null}

      {card ? (
        <article className="mx-auto max-w-md overflow-hidden rounded-2xl border-2 border-ink bg-white print:max-w-none print:rounded-none print:border">
          <div className="bg-brand px-5 py-3 text-white print:[print-color-adjust:exact]">
            <p className="text-xs font-semibold tracking-widest uppercase opacity-90">{card.hospitalName}</p>
            <p className="text-lg font-bold">Your care after discharge</p>
          </div>
          <div className="grid grid-cols-[auto_1fr] items-center gap-4 p-5">
            {/* eslint-disable-next-line @next/next/no-img-element -- data URL drawn on our server */}
            <img src={card.qr} alt="QR code to start on WhatsApp" width={140} height={140} className="rounded-lg ring-1 ring-line" />
            <div>
              <p className="text-sm font-semibold">1. Scan with the phone camera</p>
              <p className="text-sm text-muted">2. WhatsApp opens with the code typed · 3. Tap Send</p>
              <p className="mt-2 text-xs text-muted">No camera? WhatsApp this to</p>
              <p className="font-mono text-base font-bold tabular-nums">{phone(card.whatsapp)}</p>
              <p className="mt-2 text-xs text-muted">Your code</p>
              <p className="font-mono text-2xl font-bold tracking-[0.2em]">START {card.code}</p>
              <p className="mt-1 text-xs text-muted">
                Voice notes in <span lang={card.language}>{LANGUAGE_INFO[card.language].native}</span>
              </p>
            </div>
          </div>
          <div className="border-t border-line px-5 py-3">
            <p className="flex items-center gap-1.5 text-sm font-bold text-red-flag">
              <Icon.Alert size={16} /> Call the ward if
            </p>
            <p className="mt-1 text-sm">Fever · Pus or fluid from the stitches · Heavy bleeding · Pain 7 or more</p>
          </div>
          <div className="grid grid-cols-3 border-t border-line text-center text-sm">
            <div className="border-r border-line p-3">
              <p className="text-xs text-muted">Emergency</p>
              <p className="text-xl font-bold text-red-flag">108</p>
            </div>
            <div className="border-r border-line p-3">
              <p className="text-xs text-muted">PM-JAY help</p>
              <p className="text-xl font-bold">14555</p>
            </div>
            <div className="p-3">
              <p className="text-xs text-muted">Follow-up</p>
              <p className="font-bold">{card.followUpDate ? fmt(card.followUpDate) : "As advised"}</p>
            </div>
          </div>
          <p className="border-t border-line px-5 py-2 text-[11px] text-muted">
            The code works once and expires on {fmt(card.expiresAt)}. The hospital will never ask for OTP, money or Aadhaar on WhatsApp.
          </p>
        </article>
      ) : null}
    </div>
  );
}
