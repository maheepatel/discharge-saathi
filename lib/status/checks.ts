import "server-only";
import { smsProvider } from "@/lib/channels/sms";
import { env } from "@/lib/config/env";
import { SARVAM } from "@/lib/config/constants";
import { createSupabaseAdminClient } from "@/lib/db/supabase-server";

// Live health of every connected tool, checked from inside this server (so on
// Vercel it uses Vercel's keys). Never returns secret values, only yes/no and
// short, safe details.

export type Check = { name: string; role: string; ok: boolean | null; detail: string; fix?: string; ms?: number };

const GRAPH = "https://graph.facebook.com/v21.0";

async function timed<T>(fn: () => Promise<T>): Promise<{ v: T | null; ms: number; err?: string }> {
  const t = Date.now();
  try {
    return { v: await fn(), ms: Date.now() - t };
  } catch (e) {
    return { v: null, ms: Date.now() - t, err: e instanceof Error ? e.name : "error" };
  }
}

const json = async (url: string, init?: RequestInit) => {
  const r = await fetch(url, { ...init, signal: AbortSignal.timeout(12_000), cache: "no-store" });
  return { status: r.status, body: (await r.json().catch(() => null)) as Record<string, unknown> | null };
};

export async function runChecks(siteOrigin: string): Promise<Check[]> {
  const out: Check[] = [];
  out.push({
    name: "Mode",
    role: "Real data or made-up demo data",
    ok: true,
    detail: env.DEMO_MODE ? "DEMO_MODE=true: made-up patients, no messages sent" : "Live: real database and real WhatsApp",
  });
  if (env.DEMO_MODE) return out;

  // Database
  const db = createSupabaseAdminClient();
  const dbr = await timed(async () => (db ? await db.from("hospitals").select("id").limit(1) : null));
  out.push({
    name: "Database (Supabase)",
    role: "Patients, plans, flags, logins",
    ok: Boolean(dbr.v && !dbr.v.error),
    detail: !db ? "Not configured" : dbr.v?.error ? `Query failed (${dbr.v.error.code ?? "error"})` : "Connected",
    fix: !db ? "Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY" : undefined,
    ms: dbr.ms,
  });

  // OpenAI
  const ai = env.OPENAI_API_KEY
    ? await timed(() => json(`https://api.openai.com/v1/models/${encodeURIComponent(env.OPENAI_MODEL)}`, { headers: { authorization: `Bearer ${env.OPENAI_API_KEY}` } }))
    : null;
  out.push({
    name: "AI (OpenAI)",
    role: "Turns dictation and replies into strict fields",
    ok: ai ? ai.v?.status === 200 : false,
    detail: !ai ? "OPENAI_API_KEY not set" : ai.v?.status === 200 ? `Model ${env.OPENAI_MODEL} available` : `HTTP ${ai.v?.status ?? ai.err}`,
    fix: !ai || ai.v?.status === 401 ? "Set a valid OPENAI_API_KEY" : undefined,
    ms: ai?.ms,
  });

  // Sarvam (voice out); also proves speech-to-text and OCR keys.
  const tts = env.SARVAM_API_KEY
    ? await timed(() =>
        json(`${SARVAM.baseUrl}/text-to-speech`, {
          method: "POST",
          headers: { "api-subscription-key": env.SARVAM_API_KEY!, "content-type": "application/json" },
          body: JSON.stringify({ text: "Test", language_code: "en-IN", target_language_code: "en-IN", model: SARVAM.ttsModel, speaker: SARVAM.speakers["en-IN"], output_audio_codec: "mp3" }),
        }),
      )
    : null;
  const ttsOk = Boolean(tts?.v?.status === 200 && Array.isArray(tts.v.body?.audios));
  out.push({
    name: "Voice (Sarvam)",
    role: "Voice notes out, voice replies in, document OCR",
    ok: ttsOk,
    detail: !tts ? "SARVAM_API_KEY not set: replies go as text only" : ttsOk ? "Voice note generated" : `HTTP ${tts.v?.status ?? tts.err}`,
    fix: ttsOk ? undefined : "Set SARVAM_API_KEY (dashboard.sarvam.ai), then redeploy",
    ms: tts?.ms,
  });

  // WhatsApp token, number, webhook target, account link
  const token = env.WHATSAPP_ACCESS_TOKEN;
  if (!token || !env.WHATSAPP_PHONE_NUMBER_ID) {
    out.push({ name: "WhatsApp", role: "Messages to and from families", ok: false, detail: "Token or phone number ID not set", fix: "Set WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID" });
  } else {
    const auth = { headers: { authorization: `Bearer ${token}` } };
    const dbg = await timed(() => json(`${GRAPH}/debug_token?input_token=${encodeURIComponent(token)}`, auth));
    const d = (dbg.v?.body?.data ?? {}) as { is_valid?: boolean; expires_at?: number; app_id?: string; granular_scopes?: { scope: string; target_ids?: string[] }[] };
    const exp = d.expires_at === 0 ? "never expires" : d.expires_at ? `expires ${new Date(d.expires_at * 1000).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}` : "";
    out.push({
      name: "WhatsApp token",
      role: "Lets the app send messages",
      ok: d.is_valid === true,
      detail: d.is_valid ? `Valid, ${exp}` : "Expired or invalid",
      fix: d.is_valid ? (d.expires_at ? "Use a System User token that never expires" : undefined) : "Generate a new token and redeploy",
      ms: dbg.ms,
    });

    const num = await timed(() => json(`${GRAPH}/${env.WHATSAPP_PHONE_NUMBER_ID}?fields=display_phone_number,quality_rating`, auth));
    out.push({
      name: "WhatsApp number",
      role: "The number families message",
      ok: num.v?.status === 200,
      detail: num.v?.status === 200 ? `${String(num.v.body?.display_phone_number)} · quality ${String(num.v.body?.quality_rating ?? "n/a")}` : `HTTP ${num.v?.status ?? num.err}`,
      ms: num.ms,
    });

    if (d.app_id && env.WHATSAPP_APP_SECRET) {
      const sub = await timed(() => json(`${GRAPH}/${d.app_id}/subscriptions?access_token=${encodeURIComponent(`${d.app_id}|${env.WHATSAPP_APP_SECRET}`)}`));
      const wa = ((sub.v?.body?.data ?? []) as { object?: string; callback_url?: string; fields?: { name: string }[] }[]).find((s) => s.object === "whatsapp_business_account");
      const target = wa?.callback_url ?? "";
      const pointsHere = target.startsWith(siteOrigin);
      const hasMessages = Boolean(wa?.fields?.some((f) => f.name === "messages"));
      out.push({
        name: "Webhook (Meta → this app)",
        role: "Where Meta delivers family messages",
        ok: pointsHere && hasMessages,
        detail: !wa ? "No webhook set" : `${new URL(target).host}${pointsHere ? " (this site)" : " (NOT this site)"} · messages ${hasMessages ? "subscribed" : "NOT subscribed"}`,
        fix: pointsHere && hasMessages ? undefined : `Meta → WhatsApp → Configuration → Callback URL ${siteOrigin}/api/whatsapp/webhook, subscribe "messages"`,
        ms: sub.ms,
      });
    }

    const waba = d.granular_scopes?.find((g) => g.scope === "whatsapp_business_messaging")?.target_ids?.[0];
    if (waba && d.app_id) {
      const apps = await timed(() => json(`${GRAPH}/${waba}/subscribed_apps`, auth));
      const linked = ((apps.v?.body?.data ?? []) as { whatsapp_business_api_data?: { id?: string } }[]).some((a) => a.whatsapp_business_api_data?.id === d.app_id);
      out.push({
        name: "WhatsApp account ↔ app link",
        role: "Without it Meta never forwards messages",
        ok: linked,
        detail: linked ? "Linked" : "Not linked",
        fix: linked ? undefined : `POST ${GRAPH}/${waba}/subscribed_apps with the token`,
        ms: apps.ms,
      });
    }
  }

  out.push({
    name: "SMS fallback",
    role: "Emergency alerts when WhatsApp fails",
    ok: smsProvider() ? true : null,
    detail: smsProvider() === "smsgate" ? "Android phone gateway (free)" : smsProvider() === "twilio" ? "Twilio" : "Not configured (optional)",
  });
  out.push({
    name: "Daily reminders (cron)",
    role: "Check-ins day 1·3·7·14, medicines, visit reminder at 09:00 IST",
    ok: env.CRON_SECRET ? true : false,
    detail: env.CRON_SECRET ? "CRON_SECRET set" : "CRON_SECRET not set: the daily job refuses to run",
    fix: env.CRON_SECRET ? undefined : "Set CRON_SECRET and redeploy",
  });
  return out;
}
