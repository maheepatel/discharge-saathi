import { LegalPage } from "@/app/components/legal-page";

export const metadata = { title: "Terms" };

export default function TermsPage() {
  return (
    <LegalPage title="Terms of use" updated="30 November 2026">
      <section>
        <h2>Not an emergency service</h2>
        <p>
          Discharge-Saathi does not replace a doctor or an ambulance. If someone has trouble breathing, heavy bleeding,
          fainting or chest pain, call 108 or go to the nearest hospital now.
        </p>
      </section>
      <section>
        <h2>What the service does</h2>
        <p>
          It shares the discharge plan your hospital approved, asks short check-in questions, and tells the nurse when
          an answer needs attention. Benefit and insurance answers come from a cited table and may be out of date;
          confirm with the hospital desk or the PM-JAY helpline 14555.
        </p>
      </section>
      <section>
        <h2>For hospital staff</h2>
        <ul>
          <li>Approve a plan only after checking it against the original discharge summary.</li>
          <li>Keep your sign-in private. Every approval is recorded under your name.</li>
          <li>Do not enter Aadhaar numbers or data not needed for follow-up.</li>
        </ul>
      </section>
      <section>
        <h2>Demo</h2>
        <p>The public demo uses made-up patients only. Do not enter real patient data into it.</p>
      </section>
    </LegalPage>
  );
}
