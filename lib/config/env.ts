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

    ANTHROPIC_API_KEY: optional,
    SARVAM_API_KEY: optional,
    WISPR_API_KEY: optional,

    NEXT_PUBLIC_SUPABASE_URL: optional.refine((v) => v === undefined || URL.canParse(v), "must be a URL"),
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: optional,
    SUPABASE_SECRET_KEY: optional,

    WHATSAPP_ACCESS_TOKEN: optional,
    WHATSAPP_PHONE_NUMBER_ID: optional,
    WHATSAPP_APP_SECRET: optional,
    WHATSAPP_VERIFY_TOKEN: optional,

    // "sarvam" sends photos and scans to Sarvam Vision first (D8); "claude" reads them directly.
    OCR_PROVIDER: z.enum(["claude", "sarvam"]).default("claude"),

    AI_DAILY_CALL_LIMIT: z.coerce.number().int().positive().default(500),

    // Signs demo-mode staff sessions. Optional locally (a random per-process
    // secret is used); set it on Vercel so sessions survive across instances.
    DEMO_SESSION_SECRET: optional.refine((v) => v === undefined || v.length >= 32, "must be at least 32 characters"),
  })
  .superRefine((env, ctx) => {
    // Outside demo mode, the paid services and the database are required.
    if (env.DEMO_MODE) return;
    const required = [
      "ANTHROPIC_API_KEY",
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

export const features = {
  whatsapp: Boolean(env.WHATSAPP_ACCESS_TOKEN),
  wisprStt: Boolean(env.WISPR_API_KEY),
} as const;
