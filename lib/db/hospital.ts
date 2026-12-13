import "server-only";
import { env } from "@/lib/config/env";
import { z } from "zod";
import { createSupabaseAdminClient, createSupabaseServerClient } from "@/lib/db/supabase-server";
import type { StaffContext } from "@/lib/db/types";
import { DEMO_HOSPITAL } from "@/lib/demo/fixtures";
import { opdFromSettings, type OpdHours } from "@/lib/appointments/slots";

// The signed-in staff member's hospital: name and public numbers for cards
// and summaries. Real mode reads the hospitals row (RLS: own hospital only).

export type Hospital = { id: string; name: string; whatsappE164: string | null; wardPhoneE164: string | null; city?: string | null; address?: string | null; opd?: OpdHours };
export type HospitalEdit = { name: string; city: string; address: string; wardPhoneE164: string; whatsappE164: string; opd?: { days: number[]; sessions: { from: number; to: number }[]; slotMinutes: number } };

// Demo mode: settings edits live in server memory on top of the fixture.
const g = globalThis as typeof globalThis & { __dsHospital?: Partial<Hospital> };
export function demoHospitalName(): string {
  return g.__dsHospital?.name ?? DEMO_HOSPITAL.name;
}

const Row = z.object({
  id: z.uuid(),
  name: z.string(),
  whatsapp_display_e164: z.string().nullable().optional(),
  ward_phone_e164: z.string().nullable().optional(),
  city: z.string().nullable().optional(),
  address: z.string().nullable().optional(),
  settings: z.unknown().optional(),
});

/**
 * The ward phone for alerts. Uses the server-only admin client because alerts
 * also fire with no signed-in user (WhatsApp replies, the daily job); the
 * hospital id always comes from our own patient or staff row, never the caller.
 */
export async function wardPhoneFor(staff: StaffContext): Promise<string | null> {
  if (staff.mode === "demo") return env.DEMO_ALERT_PHONE ?? "+919000000099";
  const admin = createSupabaseAdminClient();
  if (!admin) return null;
  const { data, error } = await admin.from("hospitals").select("ward_phone_e164").eq("id", staff.hospitalId).maybeSingle();
  if (error || !data) return null;
  return (data.ward_phone_e164 as string | null) ?? null;
}

/**
 * Everyone who gets a red-flag SMS: the ward phone plus every staff member of
 * this hospital marked receives_escalations (doctors, nurse in charge) who has
 * a phone saved. Deduplicated. Admin client for the same reason as above.
 */
export async function alertPhonesFor(staff: StaffContext): Promise<string[]> {
  const ward = await wardPhoneFor(staff);
  if (staff.mode === "demo") return ward ? [ward] : [];
  const admin = createSupabaseAdminClient();
  if (!admin) return ward ? [ward] : [];
  const { data, error } = await admin
    .from("staff")
    .select("phone_e164")
    .eq("hospital_id", staff.hospitalId)
    .eq("receives_escalations", true)
    .not("phone_e164", "is", null)
    .limit(20);
  const team = error ? [] : (data ?? []).map((r) => r.phone_e164 as string);
  return [...new Set([ward, ...team].filter((p): p is string => Boolean(p)))];
}

export async function getHospital(staff: StaffContext): Promise<Hospital> {
  if (staff.mode === "demo") {
    return { id: DEMO_HOSPITAL.id, name: DEMO_HOSPITAL.name, whatsappE164: DEMO_HOSPITAL.whatsappE164, wardPhoneE164: "+919000000099", city: null, address: null, opd: opdFromSettings(null), ...g.__dsHospital };
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) throw new Error("Supabase is not configured");
  const { data, error } = await supabase
    .from("hospitals")
    .select("*")
    .eq("id", staff.hospitalId)
    .single();
  if (error || !data) throw new Error(`hospital query failed: ${error?.code ?? "none"}`);
  const h = Row.parse(data);
  return { id: h.id, name: h.name, whatsappE164: h.whatsapp_display_e164 ?? null, wardPhoneE164: h.ward_phone_e164 ?? null, city: h.city ?? null, address: h.address ?? null, opd: opdFromSettings(h.settings) };
}

export async function updateHospital(staff: StaffContext, e: HospitalEdit): Promise<boolean> {
  const row = { name: e.name, city: e.city || null, address: e.address || null, ward_phone_e164: e.wardPhoneE164 || null, whatsapp_display_e164: e.whatsappE164 || null, ...(e.opd ? { settings: { opd: e.opd } } : {}) };
  if (staff.mode === "demo") {
    g.__dsHospital = { name: row.name, city: row.city, address: row.address, wardPhoneE164: row.ward_phone_e164, whatsappE164: row.whatsapp_display_e164, opd: opdFromSettings(e.opd ? { opd: e.opd } : null) };
    return true;
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) return false;
  const { data, error } = await supabase.from("hospitals").update(row).eq("id", staff.hospitalId).select("id");
  return !error && (data?.length ?? 0) === 1;
}

/** OPD hours for WhatsApp booking (no signed-in user: admin client, id from our own patient row). */
export async function opdHoursFor(hospitalId: string): Promise<OpdHours> {
  if (env.DEMO_MODE) return g.__dsHospital?.opd ?? opdFromSettings(null);
  const admin = createSupabaseAdminClient();
  if (!admin) return opdFromSettings(null);
  const { data, error } = await admin.from("hospitals").select("settings").eq("id", hospitalId).maybeSingle();
  return opdFromSettings(error ? null : data?.settings);
}
