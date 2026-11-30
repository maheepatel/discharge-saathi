import Link from "next/link";

export const metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center px-4">
      <p className="text-sm font-semibold text-brand">404</p>
      <h1 className="mt-2 text-3xl font-bold">This page isn&apos;t here.</h1>
      <p className="mt-3 text-muted">The link may be old, or the patient record may have moved.</p>
      <p className="mt-2 text-sm text-muted">In demo mode, patients you added are cleared whenever the server restarts.</p>
      <Link href="/" className="mt-6 font-semibold text-brand underline underline-offset-4">
        Go to the start page
      </Link>
    </main>
  );
}
