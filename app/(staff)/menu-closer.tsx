"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

// Closes the account menu (<details id="account-menu">) on navigation, outside click or Escape.
export function MenuCloser() {
  const path = usePathname();
  useEffect(() => {
    const menu = () => document.getElementById("account-menu") as HTMLDetailsElement | null;
    menu()?.removeAttribute("open");
    const onClick = (e: MouseEvent) => { const m = menu(); if (m?.open && !m.contains(e.target as Node)) m.open = false; };
    const onKey = (e: KeyboardEvent) => { const m = menu(); if (e.key === "Escape" && m) m.open = false; };
    document.addEventListener("click", onClick);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("click", onClick); document.removeEventListener("keydown", onKey); };
  }, [path]);
  return null;
}
