"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { Icon } from "@/app/components/icons";

// A short "how to try it" guide for first-time users (judges). Can be hidden;
// the choice is remembered in this browser only.
const KEY = "ds-walkthrough-hidden";

const STEPS = [
  { icon: Icon.Mic, title: "New discharge", text: "Speak the plan with Wispr Flow (or upload a PDF, photo or Excel). End with “create draft”." },
  { icon: Icon.CheckCircle, title: "Review & approve", text: "Check the ℞ table with 1-0-1 doses, edit if needed. Nothing reaches the family before this." },
  { icon: Icon.File, title: "Approve & print", text: "One click approves and prints the report with the WhatsApp QR on it. The family scans it and WhatsApp opens." },
  { icon: Icon.Phone, title: "Follow-up", text: "Voice check-ins on days set by the illness (daily early for dengue and fractures). Red answers appear here first: call, then Mark called." },
];

const noop = () => () => {};
function readHidden(): boolean {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false; // storage blocked: just show it
  }
}

export function Walkthrough() {
  const stored = useSyncExternalStore(noop, readHidden, () => false);
  const [hiddenNow, setHidden] = useState(false);
  if (stored || hiddenNow) return null;

  return (
    <section aria-label="How to try Discharge-Saathi" className="rounded-2xl bg-teal-50 p-4 ring-1 ring-inset ring-brand/20 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <p className="font-semibold text-brand">How to try it in 4 steps</p>
        <button
          type="button"
          className="text-xs font-semibold text-muted hover:text-ink"
          onClick={() => {
            setHidden(true);
            try {
              localStorage.setItem(KEY, "1");
            } catch {
              /* ignore */
            }
          }}
        >
          Hide
        </button>
      </div>
      <ol className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {STEPS.map((s, i) => (
          <li key={s.title} className="rounded-xl bg-white p-3 ring-1 ring-line">
            <p className="flex items-center gap-2 text-sm font-semibold">
              <span className="grid size-6 place-items-center rounded-full bg-brand text-xs text-white">{i + 1}</span>
              <s.icon size={16} /> {s.title}
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-muted">{s.text}</p>
          </li>
        ))}
      </ol>
      <Link href="/intake" className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-brand hover:underline">
        Start with a new discharge <Icon.ChevronRight size={16} />
      </Link>
    </section>
  );
}
