import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="mx-auto w-full max-w-5xl px-4 py-8 text-sm text-muted">
      <nav aria-label="Legal" className="flex flex-wrap gap-x-5 gap-y-2">
        <Link href="/privacy" className="hover:text-ink underline-offset-4 hover:underline">
          Privacy
        </Link>
        <Link href="/terms" className="hover:text-ink underline-offset-4 hover:underline">
          Terms
        </Link>
        <a href="mailto:contact@discharge-saathi.invalid" className="hover:text-ink underline-offset-4 hover:underline">
          Contact
        </a>
        <span>In an emergency, call 108.</span>
      </nav>
    </footer>
  );
}
