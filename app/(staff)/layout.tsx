import Link from "next/link";
import type { ReactNode } from "react";
import { Icon } from "@/app/components/icons";
import { signOut } from "@/app/login/actions";
import { requireStaffPage } from "@/lib/auth/guard";
import { getHospital } from "@/lib/db/hospital";
import { NavLinks } from "./nav-links";
import { MenuCloser } from "./menu-closer";

// Every page under (staff) needs a staff session. Route handlers check again
// with requireStaff(): a layout guard alone is not authorization.
// Responsive: on phones the nav shows icons (with labels for screen readers),
// from 640 px it shows words; the header never wraps.
export default async function StaffLayout({ children }: { children: ReactNode }) {
  const staff = await requireStaffPage();
  const hospitalName = await getHospital(staff).then((h) => h.name).catch(() => null);
  const menuLink = "flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-ink hover:bg-paper";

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
          <NavLinks />
          <MenuCloser />
          <div className="ml-auto flex shrink-0 items-center gap-2 text-sm">
            {staff.mode === "demo" ? (
              <span className="hidden rounded-full bg-amber-50 px-2.5 py-1 text-xs font-bold tracking-wide text-amber-flag sm:inline">DEMO</span>
            ) : null}
            <details id="account-menu" className="group relative">
              <summary className="flex h-10 cursor-pointer list-none items-center gap-2 rounded-xl px-1.5 hover:bg-paper [&::-webkit-details-marker]:hidden" aria-label="Account menu">
                <span className="grid size-8 place-items-center rounded-full bg-brand text-xs font-bold text-white">{staff.displayName.charAt(0)}</span>
                <span className="hidden max-w-32 truncate text-muted xl:inline">{staff.displayName}</span>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-muted transition group-open:rotate-180" aria-hidden>
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </summary>
              <div className="absolute right-0 z-20 mt-2 w-64 rounded-2xl border border-line bg-white p-2 shadow-lg">
                <div className="border-b border-line px-3 pt-1 pb-3">
                  <p className="truncate font-semibold">{staff.displayName}</p>
                  <p className="truncate text-xs text-muted">
                    {staff.role}
                    {hospitalName ? ` · ${hospitalName}` : ""}
                    {staff.mode === "demo" ? " · demo" : ""}
                  </p>
                </div>
                <Link href="/settings" className={menuLink}>
                  <Icon.Shield size={16} /> Hospital settings
                </Link>
                <Link href="/status" className={menuLink}>
                  <Icon.Activity size={16} /> System status
                </Link>
                <form action={signOut} className="border-t border-line pt-1">
                  <button type="submit" className={`${menuLink} w-full text-left`}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />
                    </svg>
                    Sign out
                  </button>
                </form>
              </div>
            </details>
          </div>
        </div>
      </header>
      <div className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:py-8">{children}</div>
    </div>
  );
}
