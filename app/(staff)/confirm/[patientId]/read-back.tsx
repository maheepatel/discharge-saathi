"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "@/app/components/icons";
import { Button, Card } from "@/app/components/ui";
import { readBackCommand } from "@/lib/text/read-back";
import { usePrint } from "./report-print";

// Read-back agent: the browser reads the draft aloud to the doctor, then
// listens for one word. "Verified" approves after a 3-second countdown with
// Cancel; "edit" stops; "repeat" reads again. If the dose check flagged
// anything, voice approval is off and the button must be pressed.

type Rec = { lang: string; continuous: boolean; interimResults: boolean; start(): void; stop(): void; onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null; onend: (() => void) | null; onerror: (() => void) | null };
type Phase = "idle" | "reading" | "listening" | "countdown" | "stopped";

export function ReadBack({ lines, doseWarnings }: { lines: string[]; doseWarnings: number }) {
  const { run, busy } = usePrint();
  const [phase, setPhase] = useState<Phase>("idle");
  const [at, setAt] = useState(-1);
  const [heard, setHeard] = useState("");
  const [count, setCount] = useState(3);
  const rec = useRef<Rec | null>(null);
  const live = useRef(true);
  // Each read-back gets a run number. Stop (or a new read) bumps it, so a line
  // that finishes late, or a guard timer that fires seconds after Stop, sees a
  // stale number and goes no further. A flag reset on a timer let it carry on.
  const runId = useRef(0);

  useEffect(() => {
    live.current = true; // React runs effects twice in development: re-arm after the first cleanup.
    return () => {
      live.current = false;
      window.speechSynthesis?.cancel();
      rec.current?.stop();
    };
  }, []);

  useEffect(() => {
    if (phase !== "countdown") return;
    const id = setTimeout(() => {
      if (count > 1) setCount(count - 1);
      else {
        setPhase("idle");
        void run({ approve: true });
      }
    }, 1000);
    return () => clearTimeout(id);
  }, [phase, count, run]);

  function speak(text: string): Promise<void> {
    return new Promise((resolve) => {
      // Chrome sometimes never fires onend (hidden tab, voice not loaded):
      // move on after a generous estimate so the read-back can't hang.
      let over = false;
      const done = () => {
        if (!over) {
          over = true;
          clearTimeout(guard);
          resolve();
        }
      };
      const guard = setTimeout(done, 2000 + text.split(/\s+/).length * 500);
      const u = new SpeechSynthesisUtterance(text);
      u.lang = "en-IN";
      u.rate = 0.95;
      u.onend = done;
      u.onerror = done;
      window.speechSynthesis.speak(u);
    });
  }

  async function read() {
    if (!("speechSynthesis" in window)) return setPhase("stopped");
    const id = ++runId.current;
    const current = () => live.current && id === runId.current;
    rec.current?.stop();
    window.speechSynthesis.cancel();
    setHeard("");
    setPhase("reading");
    for (let i = 0; i < lines.length; i++) {
      if (!current()) return;
      setAt(i);
      await speak(lines[i]!);
    }
    if (!current()) return;
    setAt(-1);
    listen(id);
  }

  function listen(id: number) {
    const w = window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec };
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor) return setPhase("stopped");
    const r = new Ctor();
    r.lang = "en-IN";
    r.continuous = false;
    r.interimResults = false;
    r.onresult = (e) => {
      if (id !== runId.current) return;
      const said = e.results[e.results.length - 1]![0].transcript.trim();
      setHeard(said);
      const cmd = readBackCommand(said);
      if (cmd === "repeat") return void read();
      if (cmd === "edit") {
        setPhase("stopped");
        document.getElementById("plan-editor")?.scrollIntoView({ behavior: "smooth", block: "start" });
        return;
      }
      if (cmd === "verify") {
        if (doseWarnings > 0) {
          setPhase("stopped");
          void speak("The dose check flagged a medicine. Please check it and press approve.");
          return;
        }
        setCount(3);
        setPhase("countdown");
      }
    };
    r.onend = () => {
      if (id === runId.current) setPhase((p) => (p === "listening" ? "stopped" : p));
    };
    r.onerror = () => {
      if (id === runId.current) setPhase("stopped");
    };
    rec.current = r;
    setPhase("listening");
    r.start();
  }

  function stop() {
    runId.current++;
    window.speechSynthesis?.cancel();
    rec.current?.stop();
    rec.current = null;
    setAt(-1);
    setPhase("stopped");
  }

  return (
    <Card className="print:hidden">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-bold"><Icon.Mic size={18} /> Read back to me</h2>
          <p className="text-sm text-muted">Hear what the AI understood. Then say <b>&ldquo;verified&rdquo;</b> to approve, <b>&ldquo;edit&rdquo;</b> to change, or <b>&ldquo;repeat&rdquo;</b>.</p>
        </div>
        {phase === "reading" || phase === "listening" ? (
          <Button kind="danger" onClick={stop}>Stop</Button>
        ) : phase === "countdown" ? (
          <Button kind="danger" onClick={stop}>Cancel ({count})</Button>
        ) : (
          <Button disabled={busy !== null} onClick={() => void read()}>
            <Icon.Mic size={18} /> {phase === "stopped" ? "Read again" : "Read back"}
          </Button>
        )}
      </div>
      {phase !== "idle" ? (
        <ol className="mt-3 space-y-1 text-sm">
          {lines.map((l, i) => (
            <li key={i} className={i === at ? "rounded bg-teal-50 px-2 py-1 font-semibold text-ink" : "px-2 py-0.5 text-muted"}>{l}</li>
          ))}
        </ol>
      ) : null}
      <p role="status" aria-live="polite" className="mt-2 text-sm">
        {phase === "listening" ? "🎙️ Listening… say verified, edit or repeat." : null}
        {phase === "countdown" ? `Heard “${heard}”. Approving and printing in ${count}…` : null}
        {phase === "stopped" && heard ? `Heard “${heard}”.` : null}
        {doseWarnings > 0 ? <span className="block text-amber-700">Dose check flagged {doseWarnings} line{doseWarnings === 1 ? "" : "s"}: approve with the button after checking.</span> : null}
      </p>
    </Card>
  );
}
