import { OG_IMAGE } from '@/lib/seo';
import type { Metadata } from 'next';
import Link from 'next/link';
import { COMPANY, SERVICE_FEE } from '@aci/web-shared';
import { CompanyContact, LEGAL_UPDATED } from '@/components/legal';
import { ProsePage } from '@/components/prose';

export const metadata: Metadata = {
  title: 'Refund and Cancellation Policy',
  description: 'Refund and cancellation policy for the Alumni Connect India scholarship service fee: full refund if the scholarship does not start.',
  alternates: { canonical: '/refund-policy' },
  openGraph: { title: 'Refund and Cancellation Policy', description: 'Refund and cancellation policy for the Alumni Connect India scholarship service fee: full refund if the scholarship does not start.', url: '/refund-policy', images: [OG_IMAGE] },
};

export default function RefundPolicyPage() {
  return (
    <ProsePage eyebrow="Legal" title="Refund and cancellation policy" updated={LEGAL_UPDATED}>
      <p>
        This policy applies to payments made to <strong>{COMPANY.legalName}</strong> on the Alumni Connect India platform. The only payment we collect is the
        one-time <strong>service fee</strong> ({SERVICE_FEE.percent}% of the total scholarship value plus {SERVICE_FEE.gstPercent}% GST), which becomes payable
        only after a partner university approves a scholarship for you. See <Link href="/pricing">Pricing</Link>.
      </p>

      <h2>1. Cancellation before payment</h2>
      <ul>
        <li>Creating an account and applying for scholarships is free, so there is nothing to refund at this stage.</li>
        <li>You can withdraw an application at any time before paying the service fee, from your portal or by writing to us. No charge applies.</li>
      </ul>

      <h2>2. When you get a full refund</h2>
      <p>You receive a <strong>full refund of the service fee and the GST charged</strong> if, after you have paid but before your scholarship becomes active:</p>
      <ul>
        <li>the partner university withdraws or cancels the approved scholarship; or</li>
        <li>you cannot be admitted to or enrol at the university for a reason that is not caused by you, such as the programme being cancelled or the seat being withdrawn.</li>
      </ul>
      <p>
        <strong>Duplicate or failed payments</strong> — for example, an amount debited twice, debited for a failed transaction, or charged in error — are
        always refunded in full, whenever they occur.
      </p>

      <h2>3. When a refund is not available</h2>
      <ul>
        <li>
          Once your scholarship is active (the service fee is paid and both agreements are signed), our service has been delivered and the service fee is not
          refundable.
        </li>
        <li>
          If you decide on your own not to take up the scholarship after paying, or a scholarship is later suspended or withdrawn because a yearly renewal was
          not completed, the university’s rules were not followed, or the information provided was false, the service fee is not refundable.
        </li>
      </ul>

      <h2>4. How to request a refund</h2>
      <ul>
        <li>
          Write to <a href={`mailto:${COMPANY.email}`}>{COMPANY.email}</a>
          {COMPANY.phone && <> or call {COMPANY.phone}</>} with your Athlete ID, Award number and payment reference (shown on your receipt and
          tax invoice).
        </li>
        <li>We acknowledge every request within 2 working days and tell you the outcome within 7 working days.</li>
        <li>
          Approved refunds are processed within <strong>7 working days</strong> to the original payment method (card, UPI, net banking or wallet). Your bank
          may take a further 5 to 7 working days to show the credit.
        </li>
        <li>For every refund we issue a GST credit note against the original tax invoice.</li>
      </ul>

      <CompanyContact title="Questions about a payment or refund" />
    </ProsePage>
  );
}
