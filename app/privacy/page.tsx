import { LegalPage } from "@/app/components/legal-page";

export const metadata = { title: "Privacy" };

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy notice" updated="30 November 2026">
      <section>
        <h2>Who we are</h2>
        <p>
          Discharge-Saathi helps a hospital follow up with patients after discharge. The hospital decides why and how
          your data is used (it is the Data Fiduciary under India&apos;s Digital Personal Data Protection Act, 2023). We
          process data only on its instructions.
        </p>
      </section>
      <section>
        <h2>What we collect</h2>
        <ul>
          <li>Name, phone number and preferred language of the patient or family contact.</li>
          <li>The discharge plan approved by a nurse: procedure, medicines, warning signs, follow-up date.</li>
          <li>Check-in answers, voice notes and wound photos you choose to send.</li>
        </ul>
        <p>We never ask for or store Aadhaar numbers, OTPs, bank details or passwords.</p>
      </section>
      <section>
        <h2>Why</h2>
        <p>
          To explain the plan in your language, ask how recovery is going, and alert the nurse when an answer matches a
          warning sign the surgeon has set. A person at the hospital makes every care decision.
        </p>
      </section>
      <section>
        <h2>Consent</h2>
        <p>
          The hospital records your consent at discharge. You can withdraw it at any time by replying STOP or telling
          the ward; messages then stop.
        </p>
      </section>
      <section>
        <h2>How long we keep it</h2>
        <p>
          Voice notes and photos are deleted after 30 days. The plan and check-in results are kept as long as the
          hospital&apos;s medical-records rules require. Data is stored in India (Mumbai region).
        </p>
      </section>
      <section>
        <h2>Who sees it</h2>
        <p>
          Only signed-in staff of your hospital. Speech and language services (Anthropic, Sarvam AI) process the text
          or audio needed to do their job. Their data-use and training terms will be confirmed and listed here before
          any real patient is enrolled.
        </p>
      </section>
      <section>
        <h2>Your rights and grievances</h2>
        <p>
          You may ask to see, correct or erase your data, or raise a grievance, with the hospital&apos;s grievance
          officer, or with us at <a className="text-brand underline" href="mailto:grievance@discharge-saathi.invalid">grievance@discharge-saathi.invalid</a>.
          We reply within 7 days.
        </p>
      </section>
    </LegalPage>
  );
}
