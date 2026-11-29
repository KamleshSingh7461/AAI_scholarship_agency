import { OG_IMAGE } from '@/lib/seo';
import type { Metadata } from 'next';
import Link from 'next/link';
import { SERVICE_FEE } from '@aci/web-shared';
import { CompanyContact, LEGAL_UPDATED } from '@/components/legal';
import { ProsePage } from '@/components/prose';

export const metadata: Metadata = {
  title: 'Pricing — Free to Apply, Fee Only if Awarded',
  description: 'Applying for sports scholarships is free. A one-time service fee of 6% of the scholarship value plus GST is payable only if a university approves your scholarship.',
  alternates: { canonical: '/pricing' },
  openGraph: { title: 'Pricing — Free to Apply, Fee Only if Awarded', description: 'Applying for sports scholarships is free. A one-time service fee of 6% of the scholarship value plus GST is payable only if a university approves your scholarship.', url: '/pricing', images: [OG_IMAGE] },
};

const inr = (n: number) => `₹${n.toLocaleString('en-IN')}`;

export default function PricingPage() {
  const total = 400000;
  const fee = Math.round((total * SERVICE_FEE.percent) / 100);
  const gst = Math.round((fee * SERVICE_FEE.gstPercent) / 100);
  return (
    <ProsePage eyebrow="Pricing" title="Simple, upfront pricing" updated={LEGAL_UPDATED}>
      <p>There are no subscriptions and no hidden charges. You pay only if a university approves a scholarship for you.</p>

      <h2>What you pay</h2>
      <ul>
        <li><strong>Athlete account:</strong> free.</li>
        <li><strong>Profile review and applications:</strong> free — apply to every scholarship you are eligible for.</li>
        <li>
          <strong>Service fee (only if a scholarship is approved):</strong> {SERVICE_FEE.percent}% of the total value of the scholarship awarded, plus{' '}
          {SERVICE_FEE.gstPercent}% GST. Paid once, online, after the university approves.
        </li>
        <li><strong>Yearly renewals:</strong> free — no further service fee.</li>
      </ul>
      <p>
        The exact service fee for each scholarship is shown on its page before you apply, and you accept it when you apply. All prices are in Indian Rupees
        (INR) and include everything — there are no processing or convenience charges.
      </p>

      <h2>Example</h2>
      <p>A 4-year scholarship worth {inr(total / 4)} per year has a total value of {inr(total)}. If it is awarded to you:</p>
      <table>
        <tbody>
          <tr>
            <td>Service fee ({SERVICE_FEE.percent}% of {inr(total)})</td>
            <td style={{ textAlign: 'right' }}>{inr(fee)}</td>
          </tr>
          <tr>
            <td>GST ({SERVICE_FEE.gstPercent}%)</td>
            <td style={{ textAlign: 'right' }}>{inr(gst)}</td>
          </tr>
          <tr>
            <td>
              <strong>Total payable, once</strong>
            </td>
            <td style={{ textAlign: 'right' }}>
              <strong>{inr(fee + gst)}</strong>
            </td>
          </tr>
        </tbody>
      </table>

      <h2>What the service fee covers</h2>
      <ul>
        <li>Review of your athlete profile and documents, and your recommendation to the partner university.</li>
        <li>Handling of your scholarship agreements with secure electronic signature.</li>
        <li>Administration of the scholarship for its full term, including the yearly renewal process and reminders.</li>
        <li>Support from our athlete support team throughout your studies.</li>
      </ul>

      <h2>Payment, invoice and refunds</h2>
      <ul>
        <li>Pay online by UPI, debit or credit card, net banking or wallet through our RBI-authorised payment partner.</li>
        <li>A GST tax invoice is sent to your email and WhatsApp immediately after payment.</li>
        <li>
          Refunds are available if the scholarship does not start — see our <Link href="/refund-policy">Refund and cancellation policy</Link>.
        </li>
      </ul>

      <CompanyContact title="Questions about pricing" />
    </ProsePage>
  );
}
