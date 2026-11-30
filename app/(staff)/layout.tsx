import Link from "next/link";
import type { ReactNode } from "react";
import { Icon } from "@/app/components/icons";
import { signOut } from "@/app/login/actions";
import { requireStaffPage } from "@/lib/auth/guard";

// Every page under (staff) needs a staff session. Route handlers check again
// with requireStaff(): a layout guard alone is not authorization.
export default async function StaffLayout({ children }: { children: ReactNode }) {
  const staff = await requireStaffPage();

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-10 border-b border-line bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center gap-4 px-4">
          <Link href="/dashboard" className="flex items-center gap-2 font-bold">
            <span className="grid size-8 place-items-center rounded-lg bg-brand text-white">
              <Icon.Plus size={18} strokeWidth={2.5} />
            </span>
            <span className="hidden sm:inline">Discharge-Saathi</span>
          </Link>
          <nav aria-label="Staff" className="flex items-center gap-1 text-sm font-medium">
            <Link href="/dashboard" className="rounded-lg px-3 py-2 hover:bg-paper">
              Dashboard
            </Link>
            <Link href="/intake" className="hidden rounded-lg px-3 py-2 whitespace-nowrap hover:bg-paper sm:block">
              New discharge
            </Link>
          </nav>
          <div className="ml-auto flex items-center gap-3 text-sm">
            {staff.mode === "demo" ? (
              <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-bold tracking-wide text-amber-flag">
                DEMO
              </span>
            ) : null}
            <span className="hidden items-center gap-2 text-muted md:flex">
              <span className="grid size-7 place-items-center rounded-full bg-paper text-xs font-bold text-ink">
                {staff.displayName.charAt(0)}
              </span>
              {staff.displayName}
            </span>
            <form action={signOut}>
              <button type="submit" className="h-10 rounded-lg px-3 font-medium whitespace-nowrap text-muted hover:bg-paper hover:text-ink">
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
