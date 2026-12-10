"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "@/app/components/icons";
import { goToLoginIfSignedOut } from "@/app/components/session";
import { Spinner, cx } from "@/app/components/ui";

// Wispr Flow in the browser: record → 16 kHz mono WAV → our server → Wispr →
// the words land in the dictation box. Works on any computer or phone with a
// microphone, no desktop app. Max 2 minutes per recording (stops by itself).

const RATE = 16_000;
const MAX_SECONDS = 120;

/** Float samples at `from` Hz → 16 kHz int16 WAV. */
export function encodeWav(chunks: Float32Array[], from: number): Uint8Array {
  const total = chunks.reduce((n, c) => n + c.length, 0);
  const ratio = from / RATE;
  const outLen = Math.floor(total / ratio);
  const all = new Float32Array(total);
  let o = 0;
  for (const c of chunks) all.set(c, (o += c.length) - c.length);
  const buf = new DataView(new ArrayBuffer(44 + outLen * 2));
  const str = (at: number, s: string) => [...s].forEach((ch, i) => buf.setUint8(at + i, ch.charCodeAt(0)));
  str(0, "RIFF");
  buf.setUint32(4, 36 + outLen * 2, true);
  str(8, "WAVE");
  str(12, "fmt ");
  buf.setUint32(16, 16, true);
  buf.setUint16(20, 1, true); // PCM
  buf.setUint16(22, 1, true); // mono
  buf.setUint32(24, RATE, true);
  buf.setUint32(28, RATE * 2, true);
  buf.setUint16(32, 2, true);
  buf.setUint16(34, 16, true);
  str(36, "data");
  buf.setUint32(40, outLen * 2, true);
  for (let i = 0; i < outLen; i++) {
    // Average the source samples that fall into this output sample.
    const a = Math.floor(i * ratio);
    const b = Math.min(total, Math.max(a + 1, Math.floor((i + 1) * ratio)));
    let sum = 0;
    for (let j = a; j < b; j++) sum += all[j]!;
    const v = Math.max(-1, Math.min(1, sum / (b - a)));
    buf.setInt16(44 + i * 2, v < 0 ? v * 0x8000 : v * 0x7fff, true);
  }
  return new Uint8Array(buf.buffer);
}

type Rec = { ctx: AudioContext; stream: MediaStream; node: ScriptProcessorNode; chunks: Float32Array[] };

export function WisprMic({ onText, disabled }: { onText: (text: string) => void; disabled?: boolean }) {
  const [state, setState] = useState<"idle" | "recording" | "sending">("idle");
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const rec = useRef<Rec | null>(null);

  useEffect(() => () => void release(), []);
  useEffect(() => {
    if (state !== "recording") return;
    const id = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [state]);
  useEffect(() => {
    if (state === "recording" && seconds >= MAX_SECONDS) void stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- stop reads refs only
  }, [seconds, state]);

  function release() {
    const r = rec.current;
    rec.current = null;
    if (!r) return;
    r.node.disconnect();
    r.stream.getTracks().forEach((t) => t.stop());
    void r.ctx.close();
  }

  async function start() {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
      const ctx = new AudioContext();
      const source = ctx.createMediaStreamSource(stream);
      // ScriptProcessor is old but works everywhere and needs no extra script file (CSP).
      const node = ctx.createScriptProcessor(4096, 1, 1);
      const chunks: Float32Array[] = [];
      node.onaudioprocess = (e) => chunks.push(new Float32Array(e.inputBuffer.getChannelData(0)));
      source.connect(node);
      node.connect(ctx.destination);
      rec.current = { ctx, stream, node, chunks };
      setSeconds(0);
      setState("recording");
    } catch {
      setError("Allow the microphone for this site, then try again.");
    }
  }

  async function stop() {
    const r = rec.current;
    if (!r) return;
    const rate = r.ctx.sampleRate;
    const chunks = r.chunks;
    release();
    if (chunks.length < 3) return setState("idle");
    setState("sending");
    const wav = encodeWav(chunks, rate);
    const res = await fetch("/api/intake/transcribe", { method: "POST", headers: { "content-type": "audio/wav" }, body: wav as BlobPart }).catch(() => null);
    if (goToLoginIfSignedOut(res)) return;
    const data = (await res?.json().catch(() => ({}))) as { text?: string; error?: string } | undefined;
    setState("idle");
    if (!res?.ok || !data?.text) return setError(data?.error ?? "Couldn't reach Wispr. Check the connection and try again.");
    onText(data.text);
  }

  const left = MAX_SECONDS - seconds;
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        disabled={disabled || state === "sending"}
        onClick={() => (state === "recording" ? stop() : start())}
        aria-pressed={state === "recording"}
        className={cx(
          "inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition disabled:opacity-60",
          state === "recording" ? "bg-red-flag text-white" : "bg-brand text-white hover:bg-brand/90",
        )}
      >
        {state === "sending" ? <Spinner /> : <Icon.Mic size={18} />}
        {state === "recording" ? `Stop · ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}` : state === "sending" ? "Wispr is writing…" : "Speak with Wispr"}
      </button>
      {state === "recording" ? (
        <span className="flex items-center gap-1.5 text-sm text-muted" aria-live="polite">
          <span className="size-2 animate-pulse rounded-full bg-red-flag" aria-hidden /> Listening{left <= 15 ? ` · stops in ${left}s` : ""}
        </span>
      ) : null}
      {error ? <span className="text-sm text-red-flag">{error}</span> : null}
    </div>
  );
}
