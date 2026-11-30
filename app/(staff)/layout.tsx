import Link from "next/link";
import type { ReactNode } from "react";
import { signOut } from "@/app/login/actions";
import { requireStaffPage } from "@/lib/auth/guard";

// Every page under (staff) needs a staff session. Route handlers check again
// with requireStaff(): a layout guard alone is not authorization.
export default async function StaffLayout({ children }: { children: ReactNode }) {
  const staff = await requireStaffPage();

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex h-14 w-full max-w-6xl items-center gap-6 px-4">
          <Link href="/dashboard" className="font-bold text-brand">
            Discharge-Saathi
          </Link>
          <nav aria-label="Staff" className="flex gap-4 text-sm font-medium">
            <Link href="/dashboard" className="hover:text-brand">
              Dashboard
            </Link>
            <Link href="/intake" className="hover:text-brand">
              Intake
            </Link>
          </nav>
          <div className="ml-auto flex items-center gap-3 text-sm">
            {staff.mode === "demo" ? (
              <span className="rounded bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-flag">DEMO</span>
            ) : null}
            <span className="hidden text-muted sm:inline">{staff.displayName}</span>
            <form action={signOut}>
              <button type="submit" className="rounded-md px-2 py-1 font-medium hover:bg-paper">
                Sign out
              </button>
            </form>
          </div>
        </div>
      </header>
      <div className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">{children}</div>
    </div>
  );
}
