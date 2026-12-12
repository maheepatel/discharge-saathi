import "server-only";
import { createSupabaseAdminClient } from "@/lib/db/supabase-server";
import type { StaffContext } from "@/lib/db/types";
import { log } from "@/lib/log";

// The patient's original documents (the uploaded discharge summary), kept in
// the private "patient-media" bucket under <hospital>/<patient>/. Server-only
// admin client; the hospital and patient ids always come from our own rows,
// and staff get short-lived signed links. Demo mode keeps them in memory.

const BUCKET = "patient-media";
const EXT: Record<string, string> = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx" };

export type PatientFile = { name: string; url: string; createdAt: string | null; label: string };

const g = globalThis as typeof globalThis & { __dsFiles?: Map<string, { name: string; createdAt: string }[]> };
const mem: Map<string, { name: string; createdAt: string }[]> = (g.__dsFiles ??= new Map());

export async function storePatientFile(staff: StaffContext, patientId: string, bytes: Uint8Array, mediaType: string, label: string): Promise<boolean> {
  const name = `${new Date().toISOString().replace(/[:.]/g, "-")}-${label.replace(/[^a-z0-9-]/gi, "").slice(0, 30) || "file"}.${EXT[mediaType] ?? "bin"}`;
  if (staff.mode === "demo") {
    mem.set(patientId, [...(mem.get(patientId) ?? []), { name, createdAt: new Date().toISOString() }]);
    return true;
  }
  const admin = createSupabaseAdminClient();
  if (!admin) return false;
  const { error } = await admin.storage.from(BUCKET).upload(`${staff.hospitalId}/${patientId}/${name}`, bytes, { contentType: mediaType, upsert: false });
  if (error) log.warn("patient_file_store_failed", { message: error.message.slice(0, 80) });
  return !error;
}

export async function listPatientFiles(staff: StaffContext, patientId: string): Promise<PatientFile[]> {
  const pretty = (n: string) => (n.includes("discharge") ? "Discharge summary (original)" : n.replace(/^[\dT-]+Z?-/, ""));
  if (staff.mode === "demo") return (mem.get(patientId) ?? []).map((f) => ({ name: f.name, url: "", createdAt: f.createdAt, label: pretty(f.name) }));
  const admin = createSupabaseAdminClient();
  if (!admin) return [];
  const prefix = `${staff.hospitalId}/${patientId}`;
  const { data, error } = await admin.storage.from(BUCKET).list(prefix, { limit: 50, sortBy: { column: "created_at", order: "desc" } });
  if (error || !data?.length) return [];
  const signed = await admin.storage.from(BUCKET).createSignedUrls(data.map((f) => `${prefix}/${f.name}`), 600);
  return data.map((f, i) => ({ name: f.name, url: signed.data?.[i]?.signedUrl ?? "", createdAt: f.created_at ?? null, label: pretty(f.name) }));
}
