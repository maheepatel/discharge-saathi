import "server-only";
import { unstable_rethrow } from "next/navigation";
import { readStaffSession } from "@/lib/auth/session";
import type { StaffContext, StaffRole } from "@/lib/db/types";
import { HttpError } from "@/lib/http/errors";
import { log } from "@/lib/log";

// Deny by default: any failure to establish a staff session means "no".
export async function getStaff(): Promise<StaffContext | null> {
  try {
    return await readStaffSession();
  } catch (err) {
    // Let Next.js control-flow errors (dynamic rendering bailout, redirect)
    // through; swallowing them breaks rendering.
    unstable_rethrow(err);
    log.warn("staff_session_failed", { name: err instanceof Error ? err.name : "unknown" });
    return null;
  }
}

// For route handlers. Throws 401 without a session, 403 for the wrong role.
export async function requireStaff(opts: { roles?: readonly StaffRole[] } = {}): Promise<StaffContext> {
  const staff = await getStaff();
  if (!staff) throw new HttpError(401, "Sign in required.");
  if (opts.roles && !opts.roles.includes(staff.role)) {
    throw new HttpError(403, "You don't have access to this.");
  }
  return staff;
}
