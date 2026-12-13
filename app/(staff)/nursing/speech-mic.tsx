"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "@/app/components/icons";
import { Button } from "@/app/components/ui";

// Browser dictation (Chrome / Edge Web Speech API, Indian English) for when
// Wispr is not set up. Final phrases are appended to the note as they come.

type Rec = { lang: string; continuous: boolean; interimResults: boolean; start(): void; stop(): void; onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null; onend: (() => void) | null; onerror: (() => void) | null };

export function SpeechMic({ onText, disabled, lang = "en-IN" }: { onText: (t: string) => void; disabled?: boolean; lang?: string }) {
  const [on, setOn] = useState(false);
  const [supported, setSupported] = useState(true);
  const rec = useRef<Rec | null>(null);
  const want = useRef(false);
  // The recogniser lives across renders: always call the newest onText, or
  // phrases land on the note as it was when Dictate was pressed (empty).
  const sink = useRef(onText);
  useEffect(() => {
    sink.current = onText;
  }, [onText]);

  useEffect(() => () => { want.current = false; rec.current?.stop(); }, []);

  function start() {
    const w = window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec };
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor) return setSupported(false);
    const r = new Ctor();
    r.lang = lang;
    r.continuous = true;
    r.interimResults = false;
    r.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i]!.isFinal) sink.current(e.results[i]![0].transcript.trim());
    };
    // Chrome stops after silence: keep listening until the nurse presses stop.
    r.onend = () => (want.current ? r.start() : setOn(false));
    r.onerror = () => { want.current = false; setOn(false); };
    rec.current = r;
    want.current = true;
    r.start();
    setOn(true);
  }
  function stop() {
    want.current = false;
    rec.current?.stop();
    setOn(false);
  }

  if (!supported) return <span className="text-xs text-muted">Voice typing needs Chrome or Edge. Type instead, or use the phone keyboard mic.</span>;
  return (
    <Button type="button" kind={on ? "danger" : "secondary"} disabled={disabled} onClick={on ? stop : start} aria-pressed={on}>
      <Icon.Mic size={18} /> {on ? "Stop dictating" : "Dictate"}
    </Button>
  );
}
