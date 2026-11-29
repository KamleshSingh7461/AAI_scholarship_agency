import { OG_IMAGE } from '@/lib/seo';
import type { Metadata } from 'next';
import Link from 'next/link';
import { COMPANY } from '@aci/web-shared';
import { CompanyContact, LEGAL_UPDATED } from '@/components/legal';
import { ProsePage } from '@/components/prose';

export const metadata: Metadata = {
  title: 'Shipping and Delivery Policy',
  description: 'Alumni Connect India delivers its services online. No physical goods are shipped. See how and when each part of the service is delivered.',
  alternates: { canonical: '/shipping-policy' },
  openGraph: { title: 'Shipping and Delivery Policy', description: 'Alumni Connect India delivers its services online. No physical goods are shipped. See how and when each part of the service is delivered.', url: '/shipping-policy', images: [OG_IMAGE] },
};

export default function ShippingPolicyPage() {
  return (
    <ProsePage eyebrow="Legal" title="Shipping and delivery policy" updated={LEGAL_UPDATED}>
      <p>
        <strong>{COMPANY.legalName}</strong> provides an online service. <strong>No physical goods are sold or shipped</strong>, and no shipping charges apply.
        Everything you receive from us is delivered digitally to your athlete portal, your registered email address and your WhatsApp number.
      </p>

      <h2>How and when the service is delivered</h2>
      <ul>
        <li><strong>Account:</strong> created instantly when you verify your mobile number with a one-time code.</li>
        <li><strong>Profile review:</strong> our team reviews a submitted profile within 3 working days and tells you the result on WhatsApp and in the portal.</li>
        <li>
          <strong>Applications:</strong> after review, eligible applications are forwarded to the partner university. Each university decides on its own
          timeline, and we update you as soon as it responds.
        </li>
        <li>
          <strong>After the university approves:</strong> your Scholarship Award Agreement and Athlete Representation Agreement are available to sign in the
          portal immediately, and the service fee can be paid online.
        </li>
        <li>
          <strong>After payment:</strong> a payment confirmation and your GST tax invoice (PDF) are sent to your email and WhatsApp within minutes, and are
          always available under Payments and Documents in the portal.
        </li>
        <li>
          <strong>Activation:</strong> your scholarship is activated as soon as the service fee is paid and both agreements are signed. Signed copies are sent
          to you by email and WhatsApp right away.
        </li>
      </ul>

      <h2>If something does not arrive</h2>
      <p>
        If you do not receive a confirmation, invoice or signed copy within 24 hours, first check your portal (all documents are always available there), then
        contact us with your Athlete ID and payment reference. Payments debited but not confirmed are reconciled automatically, and any duplicate or failed
        payment is refunded as described in our <Link href="/refund-policy">Refund and cancellation policy</Link>.
      </p>

      <CompanyContact />
    </ProsePage>
  );
}
