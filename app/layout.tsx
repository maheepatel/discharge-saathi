import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

const description =
  "Voice-first discharge follow-up for Indian hospitals: nurse-approved care plans as Hindi and Tamil voice notes, daily check-ins, and red-flag alerts decided by signed clinical rules.";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
  title: { default: "Discharge-Saathi", template: "%s · Discharge-Saathi" },
  description,
  applicationName: "Discharge-Saathi",
  openGraph: {
    type: "website",
    siteName: "Discharge-Saathi",
    title: "Discharge-Saathi: care that follows the patient home",
    description,
    locale: "en_IN",
  },
  twitter: { card: "summary", title: "Discharge-Saathi", description },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0f6e6a",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-IN">
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
