import "server-only";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/db/supabase-server";
import type { StaffContext } from "@/lib/db/types";
import { DEMO_HOSPITAL } from "@/lib/demo/fixtures";

// The signed-in staff member's hospital: name and public numbers for cards
// and summaries. Real mode reads the hospitals row (RLS: own hospital only).

export type Hospital = { id: string; name: string; whatsappE164: string | null; wardPhoneE164: string | null };

const Row = z.object({
  id: z.uuid(),
  name: z.string(),
  whatsapp_display_e164: z.string().nullable().optional(),
  ward_phone_e164: z.string().nullable().optional(),
});

export async function getHospital(staff: StaffContext): Promise<Hospital> {
  if (staff.mode === "demo") {
    return { id: DEMO_HOSPITAL.id, name: DEMO_HOSPITAL.name, whatsappE164: DEMO_HOSPITAL.whatsappE164, wardPhoneE164: "+919000000099" };
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) throw new Error("Supabase is not configured");
  const { data, error } = await supabase
    .from("hospitals")
    .select("id, name, whatsapp_display_e164, ward_phone_e164")
    .eq("id", staff.hospitalId)
    .single();
  if (error || !data) throw new Error(`hospital query failed: ${error?.code ?? "none"}`);
  const h = Row.parse(data);
  return { id: h.id, name: h.name, whatsappE164: h.whatsapp_display_e164 ?? null, wardPhoneE164: h.ward_phone_e164 ?? null };
}
