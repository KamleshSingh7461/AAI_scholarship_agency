import { OG_IMAGE } from '@/lib/seo';
import type { Metadata } from 'next';
import Link from 'next/link';
import { COMPANY, SERVICE_FEE } from '@aci/web-shared';
import { CompanyContact, LEGAL_UPDATED } from '@/components/legal';
import { ProsePage } from '@/components/prose';

export const metadata: Metadata = {
  title: 'Terms and Conditions',
  description: 'Terms and conditions for using the Alumni Connect India sports scholarship platform, operated by Alumni Connect India Private Limited.',
  alternates: { canonical: '/terms' },
  openGraph: { title: 'Terms and Conditions', description: 'Terms and conditions for using the Alumni Connect India sports scholarship platform, operated by Alumni Connect India Private Limited.', url: '/terms', images: [OG_IMAGE] },
};

export default function TermsPage() {
  return (
    <ProsePage eyebrow="Legal" title="Terms and conditions" updated={LEGAL_UPDATED}>
      <p>
        These terms govern your use of the Alumni Connect India website, athlete portal and related services (together, the “Platform”), operated by{' '}
        <strong>{COMPANY.legalName}</strong>, a company incorporated under the Companies Act, 2013 (CIN {COMPANY.cin}), with its office at{' '}
        {COMPANY.addressLines.join(', ')} (“we”, “us”, “our”). By creating an account or using the Platform you agree to these terms, our{' '}
        <Link href="/privacy">Privacy policy</Link> and our <Link href="/refund-policy">Refund and cancellation policy</Link>.
      </p>

      <h2>1. Our service</h2>
      <ul>
        <li>
          The Platform helps student-athletes apply for athletic scholarships offered by our partner universities. You create an athlete profile, upload your
          documents and apply to the scholarship programmes you are eligible for.
        </li>
        <li>
          We review your profile, recommend eligible candidates to the partner university and, once a scholarship is awarded, administer it: agreements,
          service-fee payment, GST invoice and yearly renewals.
        </li>
        <li>
          We are not a university and we do not grant admission or scholarships. The partner university decides, in its sole discretion, whether to admit a
          candidate and award a scholarship. <strong>We do not guarantee selection, admission or any scholarship.</strong>
        </li>
      </ul>

      <h2>2. Eligibility and your account</h2>
      <ul>
        <li>You log in with a one-time code sent to your registered mobile number by WhatsApp or SMS. Keep your phone secure and never share a code.</li>
        <li>Information and documents you submit must be true, complete and your own. False or misleading information may lead to rejection of an application or withdrawal of a scholarship.</li>
        <li>Athletes under 18 may use the Platform only with a parent or legal guardian, who must give consent and co-sign agreements.</li>
        <li>You are responsible for keeping your contact details up to date so that we can reach you.</li>
      </ul>

      <h2>3. Fees and payment</h2>
      <ul>
        <li>Creating an account and applying for scholarships is <strong>free</strong>. There is no application fee.</li>
        <li>
          If a partner university approves a scholarship for you, a one-time <strong>service fee</strong> is payable: {SERVICE_FEE.percent}% of the total value
          of the scholarship awarded (its value over the full term), plus GST at {SERVICE_FEE.gstPercent}%. The rate that applies is the one shown on the
          scholarship page and accepted by you when you apply. See <Link href="/pricing">Pricing</Link> for a worked example.
        </li>
        <li>No service fee is payable if no scholarship is awarded to you. No further fee is payable for yearly renewals.</li>
        <li>
          Payment is made online in Indian Rupees (INR) through our RBI-authorised payment partner, by UPI, debit or credit card, net banking or wallet. We do
          not store your card, UPI or bank credentials.
        </li>
        <li>A GST tax invoice is issued and sent to you by email and WhatsApp for every payment, and is always available in your portal.</li>
        <li>The scholarship becomes active only after the service fee is paid and both agreements are signed.</li>
      </ul>

      <h2>4. Refunds and cancellations</h2>
      <p>
        You may withdraw an application at any time before payment at no cost. Refunds of the service fee are governed by our{' '}
        <Link href="/refund-policy">Refund and cancellation policy</Link>.
      </p>

      <h2>5. Agreements and electronic signature</h2>
      <ul>
        <li>An awarded scholarship is governed by the Scholarship Award Agreement and the Athlete Representation Agreement, which you sign on the Platform.</li>
        <li>Agreements are signed electronically with a one-time code and a full audit trail, which is valid under the Information Technology Act, 2000. You can download signed copies at any time.</li>
        <li>Scholarships are renewed one academic year at a time and require your yearly registration and signature. They are personal and non-transferable and follow the partner university’s rules.</li>
      </ul>

      <h2>6. Acceptable use</h2>
      <p>
        You must not misuse the Platform: no false identities, no uploading of documents you are not entitled to use, no attempts to access other accounts or
        disrupt the service, and no use for any unlawful purpose. We may suspend or close accounts that breach these terms.
      </p>

      <h2>7. Intellectual property</h2>
      <p>
        The Platform, its design, text and software belong to {COMPANY.legalName} or its licensors. University names and logos belong to the respective
        universities and are shown with their permission. You keep ownership of the documents you upload and allow us to use them only to provide the service.
      </p>

      <h2>8. Limitation of liability</h2>
      <p>
        We provide the Platform with reasonable care and skill. To the extent permitted by law, we are not liable for decisions made by partner universities,
        for indirect or consequential loss, or for interruptions beyond our reasonable control. Our total liability to you for any claim is limited to the
        service fee paid by you for the scholarship concerned.
      </p>

      <h2>9. Changes to these terms</h2>
      <p>
        We may update these terms from time to time. The date at the top shows the latest version. Material changes are notified on the Platform or by email;
        the terms accepted with an application continue to apply to that application.
      </p>

      <h2>10. Governing law and disputes</h2>
      <p>
        These terms are governed by the laws of India. Any dispute will first be discussed in good faith; if not resolved within 30 days, it will be referred to
        arbitration by a sole arbitrator under the Arbitration and Conciliation Act, 1996, seated in Mumbai, Maharashtra, in English. Subject to this, the
        courts at Mumbai have exclusive jurisdiction.
      </p>

      <CompanyContact />
    </ProsePage>
  );
}
