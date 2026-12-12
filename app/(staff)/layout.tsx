import Link from "next/link";
import type { ReactNode } from "react";
import { Icon } from "@/app/components/icons";
import { signOut } from "@/app/login/actions";
import { requireStaffPage } from "@/lib/auth/guard";
import { getHospital } from "@/lib/db/hospital";

// Every page under (staff) needs a staff session. Route handlers check again
// with requireStaff(): a layout guard alone is not authorization.
// Responsive: on phones the nav shows icons (with labels for screen readers),
// from 640 px it shows words; the header never wraps.
export default async function StaffLayout({ children }: { children: ReactNode }) {
  const staff = await requireStaffPage();
  const hospitalName = await getHospital(staff).then((h) => h.name).catch(() => null);
  const navLink = "flex h-10 items-center gap-2 rounded-lg px-2.5 whitespace-nowrap text-muted hover:bg-paper hover:text-ink sm:px-3";

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-10 border-b border-line bg-white/90 backdrop-blur print:hidden">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center gap-2 px-4 sm:gap-4">
          <Link href="/dashboard" className="flex shrink-0 items-center gap-2 font-bold" aria-label="Discharge-Saathi home">
            <span className="grid size-9 place-items-center rounded-xl bg-brand text-white">
              <Icon.Plus size={18} strokeWidth={2.5} />
            </span>
            <span className="hidden flex-col leading-tight lg:flex">
              <span>Discharge-Saathi</span>
              {hospitalName ? <span className="max-w-48 truncate text-xs font-medium text-muted">{hospitalName}</span> : null}
            </span>
          </Link>
          <nav aria-label="Staff" className="flex min-w-0 items-center gap-1 text-sm font-medium">
            <Link href="/dashboard" className={navLink}>
              <Icon.Users size={18} />
              <span className="sr-only sm:not-sr-only">Dashboard</span>
            </Link>
            <Link href="/intake" className={navLink}>
              <Icon.Plus size={18} />
              <span className="sr-only sm:not-sr-only">New discharge</span>
            </Link>
            <Link href="/nursing" className={navLink}>
              <Icon.Mic size={18} />
              <span className="sr-only sm:not-sr-only">Nurse visits</span>
            </Link>
            <Link href="/handover" className={navLink}>
              <Icon.Note size={18} />
              <span className="sr-only sm:not-sr-only">Handover</span>
            </Link>
            <Link href="/status" className={navLink}>
              <Icon.Activity size={18} />
              <span className="sr-only sm:not-sr-only">Status</span>
            </Link>
            <Link href="/settings" className={navLink}>
              <Icon.Shield size={18} />
              <span className="sr-only md:not-sr-only">Settings</span>
            </Link>
          </nav>
          <div className="ml-auto flex shrink-0 items-center gap-2 text-sm sm:gap-3">
            {staff.mode === "demo" ? (
              <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-bold tracking-wide text-amber-flag">DEMO</span>
            ) : null}
            <span className="hidden items-center gap-2 text-muted md:flex">
              <span className="grid size-8 place-items-center rounded-full bg-paper text-xs font-bold text-ink">
                {staff.displayName.charAt(0)}
              </span>
              <span className="max-w-40 truncate">{staff.displayName}</span>
            </span>
            <form action={signOut}>
              <button type="submit" className={navLink} aria-label="Sign out">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />
                </svg>
                <span className="hidden sm:inline">Sign out</span>
              </button>
            </form>
          </div>
        </div>
      </header>
      <div className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:py-8">{children}</div>
    </div>
  );
}
