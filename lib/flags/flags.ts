import "server-only";
import { z } from "zod";
import { TIMING } from "@/lib/config/constants";
import { env } from "@/lib/config/env";
import { createSupabaseAdminClient, createSupabaseServerClient } from "@/lib/db/supabase-server";
import { FlagRowSchema, type FlagRow, type FlagView, type PatientRow, type StaffContext } from "@/lib/db/types";
import { demoStore } from "@/lib/demo/store";
import { overdueForEscalation, sortFlags } from "@/lib/flags/core";
import { stripAadhaar } from "@/lib/intake/sanitize";
import { log } from "@/lib/log";
import { sendStaffAlert } from "@/lib/stubs/part-b";
import { runCallLadder } from "@/lib/flags/call-ladder";

// Flags: created from a triaged check-in, listed red-first on the dashboard,
// marked Called by a nurse, escalated when a red one waits too long (T14).
// A red flag alerts the ward phone the moment it is created, from the server:
// it never depends on someone having the dashboard open.

/**
 * Immediate SMS for a new red flag to the ward phone and on-call staff, stating
 * the emergency. Only the patient's FIRST name and the reason, never the
 * diagnosis or full name (a ward phone screen may be seen by others).
 * Never throws: the flag is already saved and shows on the dashboard.
 */
export function redAlertText(patient: Pick<PatientRow, "display_name" | "discharge_date">, reasons: string[], now = Date.now()): string {
  const first = patient.display_name.trim().split(/\s+/)[0] ?? "Patient";
  const day = Math.max(0, Math.floor((now - Date.parse(`${patient.discharge_date}T00:00:00+05:30`)) / 86_400_000));
  const why = reasons.slice(0, 2).join("; ").slice(0, 90) || "danger sign reported";
  return `RED ALERT - ${first}, day ${day} after discharge: ${why}. Call the family now. Open the dashboard and press Mark called.`;
}

/** What the family gets on a red answer, by WhatsApp and SMS (SMS works with mobile data off). */
export function familyRedText(lang: PatientRow["language"], wardPhone: string | null): string {
  const ward = wardPhone ? ` ${wardPhone}` : "";
  const t: Record<PatientRow["language"], string> = {
    "hi-IN": `Discharge-Saathi: आपके जवाब में खतरे का संकेत है। नर्स कुछ मिनट में फ़ोन करेंगी।${ward ? ` वार्ड:${ward}।` : ""} साँस की तकलीफ़, बेहोशी या ज़्यादा खून हो तो अभी 108 पर फ़ोन करें या इमरजेंसी आएँ।`,
    "ta-IN": `Discharge-Saathi: உங்கள் பதிலில் அபாய அறிகுறி உள்ளது. செவிலியர் சில நிமிடங்களில் அழைப்பார்.${ward ? ` வார்டு:${ward}.` : ""} மூச்சுத் திணறல், மயக்கம் அல்லது அதிக ரத்தம் இருந்தால் உடனே 108 அழைக்கவும் அல்லது அவசர சிகிச்சைக்கு வாருங்கள்.`,
    "kn-IN": `Discharge-Saathi: ನಿಮ್ಮ ಉತ್ತರದಲ್ಲಿ ಅಪಾಯದ ಸೂಚನೆ ಇದೆ. ನರ್ಸ್ ಕೆಲವು ನಿಮಿಷಗಳಲ್ಲಿ ಕರೆ ಮಾಡುತ್ತಾರೆ.${ward ? ` ವಾರ್ಡ್:${ward}.` : ""} ಉಸಿರಾಟದ ತೊಂದರೆ, ಮೂರ್ಛೆ ಅಥವಾ ಹೆಚ್ಚು ರಕ್ತಸ್ರಾವವಿದ್ದರೆ ಈಗಲೇ 108ಕ್ಕೆ ಕರೆ ಮಾಡಿ ಅಥವಾ ತುರ್ತು ವಿಭಾಗಕ್ಕೆ ಬನ್ನಿ.`,
    "en-IN": `Discharge-Saathi: your answer shows a danger sign. A nurse will call you in a few minutes.${ward ? ` Ward:${ward}.` : ""} If there is trouble breathing, fainting or heavy bleeding, call 108 now or come to emergency.`,
  };
  return t[lang];
}

async function alertNewRed(staff: StaffContext, patient: PatientRow, reasons: string[]): Promise<void> {
  const requestId = crypto.randomUUID();
  try {
    await sendStaffAlert(staff, redAlertText(patient, reasons), requestId);
  } catch (err) {
    log.error("red_alert_failed", { requestId, error: err instanceof Error ? err.name : "unknown" });
  }
  // The family too: what to do while they wait, in their language.
  try {
    const [{ recipients }, { sendText }, { sendSms }, { wardPhoneFor }] = await Promise.all([
      import("@/lib/agent/whatsapp-agent"),
      import("@/lib/channels/whatsapp"),
      import("@/lib/channels/sms"),
      import("@/lib/db/hospital"),
    ]);
    const text = familyRedText(patient.language, await wardPhoneFor(staff));
    let sms = 0;
    for (const phone of await recipients(patient)) {
      await sendText(phone, `🔴 ${text}`, requestId);
      if (await sendSms(phone, text, requestId)) sms += 1;
    }
    log.warn("family_red_alert", { requestId, sms });
  } catch (err) {
    log.error("family_red_alert_failed", { requestId, error: err instanceof Error ? err.name : "unknown" });
  }
}

export async function createFlag(
  staff: StaffContext,
  patient: PatientRow,
  input: { level: "red" | "amber"; ruleIds: string[]; reasons: string[]; transcript: string; checkinId: string | null },
): Promise<string> {
  if (patient.hospital_id !== staff.hospitalId) throw new Error("cross-hospital flag refused");
  const evidence = {
    transcriptExcerpt: stripAadhaar(input.transcript).slice(0, 200),
    reasons: input.reasons.slice(0, 10),
  };
  if (staff.mode === "demo") {
    const id = crypto.randomUUID();
    demoStore().flags.push({
      id,
      patient_id: patient.id,
      level: input.level,
      rule_ids: input.ruleIds,
      created_at: new Date().toISOString(),
      called_at: null,
      escalated_at: null,
      called_by: null,
      evidence,
    });
    if (input.level === "red") await alertNewRed(staff, patient, input.reasons);
    return id;
  }
  const admin = createSupabaseAdminClient();
  if (!admin) throw new Error("Supabase is not configured");
  const { data, error } = await admin
    .from("flags")
    .insert({ patient_id: patient.id, checkin_id: input.checkinId, level: input.level, rule_ids: input.ruleIds, evidence })
    .select("id")
    .single();
  if (error || !data) throw new Error(`flag insert failed: ${error?.code ?? "none"}`);
  const id = z.object({ id: z.uuid() }).parse(data).id;
  if (input.level === "red") await alertNewRed(staff, patient, input.reasons);
  return id;
}

export async function listOpenFlagViews(staff: StaffContext): Promise<FlagView[]> {
  if (staff.mode === "demo") {
    const store = demoStore();
    const names = new Map(store.patients.filter((p) => p.hospital_id === staff.hospitalId).map((p) => [p.id, p.display_name]));
    const open = store.flags.filter((f) => f.called_at === null && names.has(f.patient_id));
    return sortFlags(open).map((f) => ({ ...f, patientName: names.get(f.patient_id) ?? "Patient" }));
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) throw new Error("Supabase is not configured");
  const { data, error } = await supabase
    .from("flags")
    .select("*, patients(display_name)")
    .is("called_at", null)
    .order("created_at", { ascending: true })
    .limit(200);
  if (error) throw new Error(`flags query failed: ${error.code}`);
  const rows = z
    .array(FlagRowSchema.extend({ patients: z.object({ display_name: z.string() }).nullable().optional() }))
    .parse(data);
  return sortFlags(rows).map(({ patients, ...f }) => ({ ...f, patientName: patients?.display_name ?? "Patient" }));
}

/** Idempotent: a second call changes nothing. Returns false if not found here. */
export async function markFlagCalled(staff: StaffContext, flagId: string): Promise<boolean> {
  if (!z.uuid().safeParse(flagId).success) return false;
  if (staff.mode === "demo") {
    const store = demoStore();
    const ids = new Set(store.patients.filter((p) => p.hospital_id === staff.hospitalId).map((p) => p.id));
    const flag = store.flags.find((f) => f.id === flagId && ids.has(f.patient_id));
    if (!flag) return false;
    if (flag.called_at === null) {
      flag.called_at = new Date().toISOString();
      flag.called_by = staff.userId;
    }
    return true;
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) throw new Error("Supabase is not configured");
  // RLS (flags_mark_called) limits this to the caller's hospital and to called_by = auth.uid().
  const { data: existing } = await supabase.from("flags").select("id, called_at").eq("id", flagId).maybeSingle();
  if (!existing) return false;
  if (existing.called_at) return true;
  const { error } = await supabase
    .from("flags")
    .update({ called_at: new Date().toISOString(), called_by: staff.userId })
    .eq("id", flagId)
    .is("called_at", null);
  if (error) throw new Error(`flag update failed: ${error.code}`);
  await supabase.from("audit_log").insert({ hospital_id: staff.hospitalId, actor: staff.userId, action: "flag_called", entity: "flag", entity_id: flagId });
  return true;
}

/** Escalates overdue red flags for this hospital and alerts the ward. */
export async function escalateOverdue(staff: StaffContext, requestId: string, now = Date.now()): Promise<number> {
  await runCallLadder(requestId, now);
  const afterMs = env.DEMO_MODE ? TIMING.escalateAfterMsDemo : TIMING.escalateAfterMs;
  const open = await listOpenFlagViews(staff);
  const due = overdueForEscalation(open, now, afterMs);
  if (due.length === 0) return 0;

  const stamp = new Date(now).toISOString();
  if (staff.mode === "demo") {
    const byId = new Map<string, FlagRow>(demoStore().flags.map((f) => [f.id, f]));
    for (const f of due) {
      const row = byId.get(f.id);
      if (row && row.escalated_at === null) row.escalated_at = stamp;
    }
  } else {
    const admin = createSupabaseAdminClient();
    if (!admin) throw new Error("Supabase is not configured");
    const { error } = await admin.from("flags").update({ escalated_at: stamp }).in("id", due.map((f) => f.id)).is("escalated_at", null);
    if (error) throw new Error(`escalation update failed: ${error.code}`);
  }
  for (const f of due) {
    // No patient name in the alert: the phone screen may be seen by others.
    await sendStaffAlert(staff, `Red flag not called for ${Math.round(afterMs / 60_000)} min. Rule ${f.rule_ids.join(", ")}. Open the dashboard.`, requestId);
  }
  log.warn("flags_escalated", { requestId, count: due.length });
  return due.length;
}

const EscalationRow = z.object({
  id: z.uuid(),
  rule_ids: z.array(z.string()),
  patients: z.object({ hospital_id: z.uuid() }).nullable(),
});

/**
 * Server-side sweep across every hospital: red flags nobody marked called
 * within the window get escalated and the ward phone is alerted again. Runs
 * from the daily job, from WhatsApp traffic and from open dashboards, so it
 * needs no browser. Uses the server-only admin client (no signed-in user).
 */
export async function escalateAllOverdue(requestId: string, now = Date.now()): Promise<number> {
  await runCallLadder(requestId, now);
  const afterMs = env.DEMO_MODE ? TIMING.escalateAfterMsDemo : TIMING.escalateAfterMs;
  if (env.DEMO_MODE) {
    const store = demoStore();
    const due = overdueForEscalation(store.flags, now, afterMs);
    const stamp = new Date(now).toISOString();
    for (const f of due) f.escalated_at = stamp;
    return due.length;
  }
  const admin = createSupabaseAdminClient();
  if (!admin) return 0;
  const cutoff = new Date(now - afterMs).toISOString();
  const { data, error } = await admin
    .from("flags")
    .select("id, rule_ids, patients(hospital_id)")
    .eq("level", "red")
    .is("called_at", null)
    .is("escalated_at", null)
    .lte("created_at", cutoff)
    .limit(100);
  if (error) throw new Error(`escalation sweep query failed: ${error.code}`);
  const rows = z.array(EscalationRow).parse(data ?? []);
  if (rows.length === 0) return 0;
  // Claim first (escalated_at is null → stamp), so two sweeps never double-alert.
  const { data: claimed, error: upErr } = await admin
    .from("flags")
    .update({ escalated_at: new Date(now).toISOString() })
    .in("id", rows.map((r) => r.id))
    .is("escalated_at", null)
    .select("id");
  if (upErr) throw new Error(`escalation update failed: ${upErr.code}`);
  const mine = new Set((claimed ?? []).map((r) => (r as { id: string }).id));
  for (const r of rows) {
    if (!mine.has(r.id) || !r.patients) continue;
    const staff: StaffContext = { mode: "supabase", userId: "00000000-0000-4000-8000-0000000000aa", hospitalId: r.patients.hospital_id, role: "nurse", displayName: "Escalation sweep" };
    await sendStaffAlert(staff, `Red flag not called for ${Math.round(afterMs / 60_000)} min. Rule ${r.rule_ids.join(", ")}. Open the dashboard.`, requestId);
  }
  log.warn("flags_escalated_sweep", { requestId, count: mine.size });
  return mine.size;
}

/** The patient a flag belongs to, within this staff member's hospital (null if not found here). */
export async function flagPatientId(staff: StaffContext, flagId: string): Promise<string | null> {
  if (!z.uuid().safeParse(flagId).success) return null;
  if (staff.mode === "demo") return demoStore().flags.find((f) => f.id === flagId)?.patient_id ?? null;
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  // RLS keeps this to the caller's hospital.
  const { data } = await supabase.from("flags").select("patient_id").eq("id", flagId).maybeSingle();
  return (data?.patient_id as string | undefined) ?? null;
}
