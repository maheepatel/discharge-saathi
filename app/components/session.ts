"use client";

/** If the session ended, go to sign-in and come back here afterwards. */
export function goToLoginIfSignedOut(res: Response | null | undefined): boolean {
  if (res?.status !== 401) return false;
  const here = `${window.location.pathname}${window.location.search}`;
  // A full reload on purpose: it drops any page state left from the ended session.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.assign(`/login?next=${encodeURIComponent(here)}`);
  return true;
}
