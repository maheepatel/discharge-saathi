import "server-only";
import { z } from "zod";

// Server-side environment, validated once at startup. Importing this from a
// client component fails the build ("server-only"), so secrets can't leak.

const optional = z
  .string()
  .trim()
  .transform((v) => (v === "" ? undefined : v))
  .optional();

const EnvSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    DEMO_MODE: z
      .enum(["true", "false"])
      .default("true")
      .transform((v) => v === "true"),

    // Off switch: "true" stops every outgoing WhatsApp/SMS message, voice note and
    // reminder (and the paid AI/voice calls behind them). Incoming messages are ignored.
    MESSAGING_PAUSED: z
      .enum(["true", "false"])
      .default("false")
      .transform((v) => v === "true"),

    ANTHROPIC_API_KEY: optional,
    OPENAI_API_KEY: optional,
    // Any chat model with strict JSON-schema output and image/PDF input.
    // gpt-5-mini was retired on chat completions (404 "deprecated", Dec 2026).
    OPENAI_MODEL: z.string().trim().min(1).default("gpt-5.4-mini"),
    // Reading a summary needs little "thinking"; low is ~2-3x faster than the default.
    // Backup when OpenAI is down or rate-limited (text only: dictation, replies, notes).
    GROQ_API_KEY: optional,
    GROQ_MODEL: z.string().trim().min(1).default("openai/gpt-oss-120b"),
    OPENAI_REASONING_EFFORT: z.enum(["none", "minimal", "low", "medium", "high"]).default("low"),
    // auto = OpenAI if its key is set, else Claude if its key is set, else the keyword reader.
    LLM_PROVIDER: z.enum(["auto", "openai", "anthropic"]).default("auto"),
    SARVAM_API_KEY: optional,
    // Sarvam image-chat model used to look at tablet photos sent on WhatsApp (Sarvam Model API).
    SARVAM_VISION_CHAT_MODEL: z.string().trim().min(1).default("gemma4"),
    WISPR_API_KEY: optional,

    // Keep only the origin: a copied ".../rest/v1/" suffix breaks every call.
    NEXT_PUBLIC_SUPABASE_URL: optional
      .refine((v) => v === undefined || URL.canParse(v), "must be a URL like https://<ref>.supabase.co")
      .transform((v) => (v === undefined ? v : new URL(v).origin)),
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: optional,
    SUPABASE_SECRET_KEY: optional,

    WHATSAPP_ACCESS_TOKEN: optional,
    // Free SMS: SMS Gateway for Android (sms-gate.app) on the hospital's own phone. Preferred when set.
    SMSGATE_USERNAME: optional,
    SMSGATE_PASSWORD: optional,
    // SMS fallback via Twilio (paid account). Optional.
    TWILIO_ACCOUNT_SID: optional,
    TWILIO_AUTH_TOKEN: optional,
    TWILIO_FROM_NUMBER: optional,
    // Emergency phone calls (Twilio Voice). Caller ID for calls; defaults to TWILIO_FROM_NUMBER.
    TWILIO_VOICE_FROM: optional,
    // Red flag nobody acted on: call the on-call nurse after this many minutes, the doctor after the second.
    ALERT_CALL_NURSE_AFTER_MIN: z.coerce.number().int().min(1).max(240).default(10),
    ALERT_CALL_DOCTOR_AFTER_MIN: z.coerce.number().int().min(1).max(480).default(20),
    // Demo mode only: a real phone that gets the ward SMS and calls (your own, for testing).
    DEMO_ALERT_PHONE: optional,
    // Public address of this app, for the "press 1" callback on alert calls. Vercel's own URL is used when unset.
    APP_URL: optional,
    WHATSAPP_PHONE_NUMBER_ID: optional,
    WHATSAPP_APP_SECRET: optional,
    WHATSAPP_VERIFY_TOKEN: optional,
    // Approved utility template for medicine reminders (works outside the 24 h window). See docs/TWILIO_SETUP.md.
    WHATSAPP_REMINDER_TEMPLATE: optional,
    WHATSAPP_REMINDER_TEMPLATE_LANG: optional,
    // Daily follow-up job (/api/cron/checkins) bearer secret.
    CRON_SECRET: optional,

    // auto = Sarvam Vision when SARVAM_API_KEY is set; direct = the LLM reads files itself ("claude" kept as an alias).
    OCR_PROVIDER: z.enum(["auto", "sarvam", "direct", "claude"]).default("auto"),

    AI_DAILY_CALL_LIMIT: z.coerce.number().int().positive().default(500),

    // Signs demo-mode staff sessions. Optional locally (a random per-process
    // secret is used); set it on Vercel so sessions survive across instances.
    DEMO_SESSION_SECRET: optional.refine((v) => v === undefined || v.length >= 32, "must be at least 32 characters"),
  })
  .superRefine((env, ctx) => {
    // Outside demo mode, the paid services and the database are required.
    if (env.DEMO_MODE) return;
    if (!env.ANTHROPIC_API_KEY && !env.OPENAI_API_KEY) {
      ctx.addIssue({ code: "custom", path: ["OPENAI_API_KEY"], message: "Set OPENAI_API_KEY or ANTHROPIC_API_KEY when DEMO_MODE=false" });
    }
    const required = [
      "SARVAM_API_KEY",
      "NEXT_PUBLIC_SUPABASE_URL",
      "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
      "SUPABASE_SECRET_KEY",
    ] as const;
    for (const key of required) {
      if (!env[key]) {
        ctx.addIssue({ code: "custom", path: [key], message: `${key} is required when DEMO_MODE=false` });
      }
    }
    // WhatsApp is all-or-nothing.
    const wa = [
      env.WHATSAPP_ACCESS_TOKEN,
      env.WHATSAPP_PHONE_NUMBER_ID,
      env.WHATSAPP_APP_SECRET,
      env.WHATSAPP_VERIFY_TOKEN,
    ];
    if (wa.some(Boolean) && !wa.every(Boolean)) {
      ctx.addIssue({ code: "custom", path: ["WHATSAPP_ACCESS_TOKEN"], message: "Set all four WHATSAPP_* values, or none" });
    }
  });

export type Env = z.infer<typeof EnvSchema>;

function loadEnv(): Env {
  const parsed = EnvSchema.safeParse(process.env);
  if (!parsed.success) {
    // Names only; never print values.
    const problems = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("\n");
    throw new Error(`Invalid environment configuration:\n${problems}`);
  }
  return parsed.data;
}

export const env = loadEnv();

export type LlmProvider = "openai" | "anthropic" | null;

/** Which model provider runs extraction. Works in demo mode too (made-up data, live AI). */
export function llmProvider(e: Env = env): LlmProvider {
  if (e.LLM_PROVIDER === "openai") return e.OPENAI_API_KEY ? "openai" : null;
  if (e.LLM_PROVIDER === "anthropic") return e.ANTHROPIC_API_KEY ? "anthropic" : null;
  if (e.OPENAI_API_KEY) return "openai";
  if (e.ANTHROPIC_API_KEY) return "anthropic";
  return null;
}

/** Whether photos and scans go through Sarvam Vision first. */
export function shouldUseSarvamOcr(e: Env = env): boolean {
  if (!e.SARVAM_API_KEY) return false;
  return e.OCR_PROVIDER === "auto" || e.OCR_PROVIDER === "sarvam";
}

export const features = {
  whatsapp: Boolean(env.WHATSAPP_ACCESS_TOKEN),
  wisprStt: Boolean(env.WISPR_API_KEY),
} as const;
