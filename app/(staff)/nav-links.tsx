"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "@/app/components/icons";
import { cx } from "@/app/components/ui";

// The four daily screens. The current one is highlighted; on phones only icons show.
const LINKS = [
  { href: "/dashboard", label: "Dashboard", icon: Icon.Users, match: ["/dashboard", "/patients", "/confirm", "/card"] },
  { href: "/intake", label: "New discharge", icon: Icon.Plus, match: ["/intake"] },
  { href: "/nursing", label: "Nurse visits", icon: Icon.Mic, match: ["/nursing"] },
  { href: "/handover", label: "Handover", icon: Icon.Note, match: ["/handover"] },
] as const;

export function NavLinks() {
  const path = usePathname();
  return (
    <nav aria-label="Staff" className="flex min-w-0 items-center gap-0.5 rounded-xl bg-paper p-1 text-sm font-medium">
      {LINKS.map((l) => {
        const active = l.match.some((m) => path === m || path.startsWith(`${m}/`));
        const I = l.icon;
        return (
          <Link
            key={l.href}
            href={l.href}
            aria-current={active ? "page" : undefined}
            title={l.label}
            className={cx("flex h-9 items-center gap-2 rounded-lg px-2.5 whitespace-nowrap transition md:px-3", active ? "bg-white text-ink shadow-xs" : "text-muted hover:text-ink")}
          >
            <I size={17} />
            <span className="sr-only md:not-sr-only">{l.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
