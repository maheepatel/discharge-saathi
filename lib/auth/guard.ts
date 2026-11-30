import "server-only";
import { redirect } from "next/navigation";
import type { StaffContext } from "@/lib/db/types";
import { getStaff } from "@/lib/http/require-staff";

// For staff pages: send anyone without a session to /login.
export async function requireStaffPage(): Promise<StaffContext> {
  const staff = await getStaff();
  if (!staff) redirect("/login");
  return staff;
}
