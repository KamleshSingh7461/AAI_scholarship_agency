import { OG_IMAGE } from '@/lib/seo';
import type { Metadata } from 'next';
import { COMPANY } from '@aci/web-shared';
import { CompanyContact, LEGAL_UPDATED } from '@/components/legal';
import { ProsePage } from '@/components/prose';

export const metadata: Metadata = {
  title: 'Privacy Policy',
  description: 'How Alumni Connect India collects, uses and protects the personal data of student-athletes and parents, in line with the DPDP Act, 2023.',
  alternates: { canonical: '/privacy' },
  openGraph: { title: 'Privacy Policy', description: 'How Alumni Connect India collects, uses and protects the personal data of student-athletes and parents, in line with the DPDP Act, 2023.', url: '/privacy', images: [OG_IMAGE] },
};

export default function PrivacyPage() {
  return (
    <ProsePage eyebrow="Legal" title="Privacy policy" updated={LEGAL_UPDATED}>
      <p>
        This policy explains how <strong>{COMPANY.legalName}</strong> (“we”, “us”), the operator of the Alumni Connect India website and athlete portal,
        collects, uses and protects the personal data of athletes, parents and guardians, references and partner-university staff. We process personal data in
        accordance with the Digital Personal Data Protection Act, 2023 and the Information Technology Act, 2000 and its rules.
      </p>

      <h2>1. Data we collect</h2>
      <ul>
        <li>Identity and contact details: name, date of birth, gender, nationality, mobile and WhatsApp number, email and address.</li>
        <li>Academic records, sports details (sport, level, rankings, medals) and any injury or medical-clearance information you choose to provide.</li>
        <li>Documents you upload: photograph, government ID, date-of-birth and address proof, marksheets and certificates.</li>
        <li>Parent or guardian details for athletes under 18, and details of the references you nominate.</li>
        <li>Payment records: amount, date, status and transaction reference. Card, UPI and bank details are handled only by our payment partner; we never see or store them.</li>
        <li>Signed agreements and their electronic-signature audit trail (time, IP address and device).</li>
        <li>Technical data needed to run the service securely: login sessions, IP address and browser type.</li>
      </ul>

      <h2>2. Why we use it</h2>
      <ul>
        <li>To create and manage your account and verify your profile.</li>
        <li>To assess eligibility, recommend you to partner universities and administer awarded scholarships and renewals.</li>
        <li>To collect the service fee, issue GST tax invoices and process refunds.</li>
        <li>To send one-time login codes and service messages by WhatsApp, SMS and email.</li>
        <li>To meet legal, tax, audit and accounting obligations and to prevent fraud.</li>
      </ul>
      <p>We process your data on the basis of your consent, given when you create your account and apply, and where required to comply with the law.</p>

      <h2>3. Who we share it with</h2>
      <ul>
        <li>The partner university you apply to, for the purpose of your application and scholarship.</li>
        <li>Our service providers, under contract and only for providing the service: cloud hosting in India, WhatsApp, SMS and email messaging, and our RBI-authorised payment partner.</li>
        <li>Government authorities, where required by law.</li>
      </ul>
      <p><strong>We do not sell or rent personal data</strong>, and we do not use it for third-party advertising.</p>

      <h2>4. Cookies</h2>
      <p>
        We use only essential cookies: one keeps you logged in to the athlete portal and one lets the website show “My dashboard” when you are logged in. We do
        not use advertising or tracking cookies.
      </p>

      <h2>5. How long we keep it</h2>
      <p>
        We keep your profile while your account is active. Signed agreements, payment records and tax invoices are kept for at least 8 years, as required by
        tax and company law. When data is no longer needed, it is deleted or anonymised.
      </p>

      <h2>6. Security</h2>
      <p>
        Data is encrypted in transit (HTTPS) and stored on secured servers. Access is restricted by role and logged. Logins use one-time codes instead of
        passwords, and documents are visible only to our review team and the university you apply to.
      </p>

      <h2>7. Children</h2>
      <p>
        For athletes under 18 we process data only with the verifiable consent of a parent or legal guardian, who also co-signs agreements on the athlete’s
        behalf.
      </p>

      <h2>8. Your rights</h2>
      <p>
        You may ask to access, correct or complete your data, ask for its erasure, withdraw consent, and nominate another person to exercise your rights. Write
        to our Grievance Officer below. Some records, such as signed agreements and payment records, must be kept for the statutory period even after a
        request for erasure.
      </p>

      <h2>9. Grievance Officer</h2>
      <p>
        {COMPANY.grievanceOfficer.name}, {COMPANY.grievanceOfficer.designation}
        <br />
        {COMPANY.legalName}, {COMPANY.addressLines.join(', ')}
        <br />
        Email: <a href={`mailto:${COMPANY.email}`}>{COMPANY.email}</a>
        {COMPANY.phone && <> · Phone: {COMPANY.phone}</>}
        <br />
        We acknowledge grievances within 48 hours and resolve them within 30 days.
      </p>

      <h2>10. Changes to this policy</h2>
      <p>We may update this policy from time to time. The date at the top shows the latest version; material changes are notified on the Platform or by email.</p>

      <CompanyContact />
    </ProsePage>
  );
}
