import { OG_IMAGE } from '@/lib/seo';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ADMIN_FEE } from '@aci/web-shared';
import { CompanyContact, LEGAL_UPDATED } from '@/components/legal';
import { ProsePage } from '@/components/prose';

export const metadata: Metadata = {
  title: 'Pricing — Free to Apply, Fee Only if Awarded',
  description: 'Applying for sports scholarships is free. A one-time admin fee of 6% of the scholarship value plus GST is payable only if a university approves your scholarship.',
  alternates: { canonical: '/pricing' },
  openGraph: { title: 'Pricing — Free to Apply, Fee Only if Awarded', description: 'Applying for sports scholarships is free. A one-time admin fee of 6% of the scholarship value plus GST is payable only if a university approves your scholarship.', url: '/pricing', images: [OG_IMAGE] },
};

const inr = (n: number) => `₹${n.toLocaleString('en-IN')}`;

export default function PricingPage() {
  const total = 400000;
  const fee = Math.round((total * ADMIN_FEE.percent) / 100);
  const gst = Math.round((fee * ADMIN_FEE.gstPercent) / 100);
  return (
    <ProsePage eyebrow="Pricing" title="Simple, upfront pricing" updated={LEGAL_UPDATED}>
      <p>Registering and applying are free. You pay the admin fee only if a university approves a scholarship for you. There are no hidden charges.</p>

      <h2>What you pay</h2>
      <ul>
        <li><strong>Athlete account:</strong> free.</li>
        <li><strong>Profile review and applications:</strong> free. A free account can apply to a limited number of universities at a time.</li>
        <li>
          <strong>Admin fee (only if a scholarship is approved):</strong> {ADMIN_FEE.percent}% of the total value of the scholarship awarded, plus{' '}
          {ADMIN_FEE.gstPercent}% GST. Paid once, online, after the university approves.
        </li>
        <li><strong>Yearly renewals:</strong> free — no further admin fee.</li>
        <li>
          <strong>Athlete membership (optional):</strong> ₹995 a year, GST included. Members apply to as many universities as they like and are shown
          first. You do not need it to apply or to receive a scholarship.
        </li>
      </ul>
      <p>
        The exact admin fee for each scholarship is shown on its page before you apply, and you accept it when you apply. All prices are in Indian Rupees
        (INR) and include everything — there are no processing or convenience charges.
      </p>

      <h2>Example</h2>
      <p>A 4-year scholarship worth {inr(total / 4)} per year has a total value of {inr(total)}. If it is awarded to you:</p>
      <table>
        <tbody>
          <tr>
            <td>Admin fee ({ADMIN_FEE.percent}% of {inr(total)})</td>
            <td style={{ textAlign: 'right' }}>{inr(fee)}</td>
          </tr>
          <tr>
            <td>GST ({ADMIN_FEE.gstPercent}%)</td>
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

      <h2>What the admin fee covers</h2>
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
