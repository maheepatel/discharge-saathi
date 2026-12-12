import "server-only";
import { env } from "@/lib/config/env";
import { createSupabaseAdminClient } from "@/lib/db/supabase-server";
import { log } from "@/lib/log";

// Appointments (migration 0010). Server/system writes use the admin client;
// staff pages read through their own session in lib/db/queries.ts. Demo mode
// and a database without the table use a per-server memory list.

export type AppointmentStatus = "booked" | "confirmed" | "cancelled" | "done" | "no_show";
export type Appointment = {
  id: string;
  hospital_id: string;
  patient_id: string;
  starts_at: string;
  doctor: string | null;
  reason: string | null;
  status: AppointmentStatus;
  source: "whatsapp" | "staff";
  created_at: string;
};

const g = globalThis as typeof globalThis & { __dsAppts?: Appointment[]; __dsApptTableMissing?: boolean };
const mem = (g.__dsAppts ??= []);
const ACTIVE: AppointmentStatus[] = ["booked", "confirmed"];

function db() {
  if (env.DEMO_MODE || g.__dsApptTableMissing) return null;
  return createSupabaseAdminClient();
}

function missing(code: string | undefined): boolean {
  if (code === "PGRST205" || code === "42P01") {
    if (!g.__dsApptTableMissing) log.warn("appointments_table_missing", { hint: "run supabase/migrations/0010_doses_appointments_notes.sql" });
    g.__dsApptTableMissing = true;
    return true;
  }
  return false;
}

/** Start times already taken at this hospital between two instants. */
export async function takenSlots(hospitalId: string, fromIso: string, toIso: string): Promise<string[]> {
  const client = db();
  if (client) {
    const { data, error } = await client
      .from("appointments")
      .select("starts_at")
      .eq("hospital_id", hospitalId)
      .in("status", ACTIVE)
      .gte("starts_at", fromIso)
      .lte("starts_at", toIso)
      .limit(2000);
    if (!error) return (data ?? []).map((r) => new Date(r.starts_at as string).toISOString());
    missing(error.code);
  }
  return mem.filter((a) => a.hospital_id === hospitalId && ACTIVE.includes(a.status) && a.starts_at >= fromIso && a.starts_at <= toIso).map((a) => a.starts_at);
}

export async function activeAppointment(patientId: string): Promise<Appointment | null> {
  const client = db();
  if (client) {
    const { data, error } = await client
      .from("appointments")
      .select("*")
      .eq("patient_id", patientId)
      .in("status", ACTIVE)
      .gte("starts_at", new Date().toISOString())
      .order("starts_at")
      .limit(1)
      .maybeSingle();
    if (!error) return (data as Appointment | null) ?? null;
    missing(error.code);
  }
  return mem.filter((a) => a.patient_id === patientId && ACTIVE.includes(a.status) && a.starts_at >= new Date().toISOString()).sort((a, b) => a.starts_at.localeCompare(b.starts_at))[0] ?? null;
}

/**
 * Book a slot. One active booking per patient: an earlier one is cancelled
 * (a reschedule). "taken" if someone else got the slot first (unique index).
 */
export async function bookAppointment(input: {
  hospitalId: string;
  patientId: string;
  startsAt: string;
  doctor: string | null;
  reason: string | null;
  source: "whatsapp" | "staff";
  phone: string | null;
}): Promise<{ ok: true; appointment: Appointment } | { ok: false; reason: "taken" | "error" }> {
  const row = {
    hospital_id: input.hospitalId,
    patient_id: input.patientId,
    starts_at: input.startsAt,
    doctor: input.doctor,
    reason: input.reason,
    status: "booked" as const,
    source: input.source,
    phone_e164: input.phone,
  };
  const client = db();
  if (client) {
    const { data, error } = await client.from("appointments").insert(row).select("*").single();
    if (!error && data) {
      await client
        .from("appointments")
        .update({ status: "cancelled", updated_at: new Date().toISOString() })
        .eq("patient_id", input.patientId)
        .in("status", ACTIVE)
        .neq("id", (data as Appointment).id);
      return { ok: true, appointment: data as Appointment };
    }
    if (error?.code === "23505") return { ok: false, reason: "taken" };
    if (!missing(error?.code)) {
      log.warn("appointment_book_failed", { code: error?.code ?? "unknown" });
      return { ok: false, reason: "error" };
    }
  }
  if (mem.some((a) => a.hospital_id === input.hospitalId && (a.doctor ?? "") === (input.doctor ?? "") && a.starts_at === input.startsAt && ACTIVE.includes(a.status))) {
    return { ok: false, reason: "taken" };
  }
  for (const a of mem) if (a.patient_id === input.patientId && ACTIVE.includes(a.status)) a.status = "cancelled";
  const appointment: Appointment = { id: crypto.randomUUID(), created_at: new Date().toISOString(), ...row };
  mem.push(appointment);
  return { ok: true, appointment };
}

export async function setAppointmentStatus(id: string, hospitalId: string, status: AppointmentStatus): Promise<boolean> {
  const client = db();
  if (client) {
    const { data, error } = await client
      .from("appointments")
      .update({ status, updated_at: new Date().toISOString() })
      .eq("id", id)
      .eq("hospital_id", hospitalId)
      .select("id");
    if (!error) return Boolean(data?.length);
    missing(error.code);
  }
  const a = mem.find((x) => x.id === id && x.hospital_id === hospitalId);
  if (a) a.status = status;
  return Boolean(a);
}

/** A hospital's appointments from now (or a patient's, all), soonest first. */
export async function listAppointments(hospitalId: string, opts: { patientId?: string; fromIso?: string; limit?: number } = {}): Promise<Appointment[]> {
  const client = db();
  if (client) {
    let q = client.from("appointments").select("*").eq("hospital_id", hospitalId);
    if (opts.patientId) q = q.eq("patient_id", opts.patientId);
    if (opts.fromIso) q = q.gte("starts_at", opts.fromIso);
    const { data, error } = await q.order("starts_at").limit(opts.limit ?? 50);
    if (!error) return (data ?? []) as Appointment[];
    missing(error.code);
  }
  return mem
    .filter((a) => a.hospital_id === hospitalId && (!opts.patientId || a.patient_id === opts.patientId) && (!opts.fromIso || a.starts_at >= opts.fromIso))
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at))
    .slice(0, opts.limit ?? 50);
}

export function __resetAppointmentsMemory(): void {
  mem.length = 0;
  g.__dsApptTableMissing = false;
}
