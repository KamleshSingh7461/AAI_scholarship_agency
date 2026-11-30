import { OG_IMAGE } from '@/lib/seo';
import type { Metadata } from 'next';
import Link from 'next/link';
import { COMPANY } from '@aci/web-shared';
import { CompanyContact, LEGAL_UPDATED } from '@/components/legal';
import { ProsePage } from '@/components/prose';

const DESCRIPTION = 'How to delete your Alumni Connect India athlete account and data, what is deleted and what the law requires us to keep.';

export const metadata: Metadata = {
  title: 'Delete your account',
  description: DESCRIPTION,
  alternates: { canonical: '/delete-account' },
  openGraph: { title: 'Delete your account', description: DESCRIPTION, url: '/delete-account', images: [OG_IMAGE] },
};

const subject = encodeURIComponent('Account deletion request');
const body = encodeURIComponent('Please delete my Alumni Connect India account.\n\nRegistered mobile: \nAthlete ID (if known): \n');

/** Linked from the Play Store listing (Data safety: account deletion URL) and from the app. */
export default function DeleteAccountPage() {
  return (
    <ProsePage eyebrow="Your data" title="Delete your account" updated={LEGAL_UPDATED}>
      <p>
        You can ask us to delete your <strong>Alumni Connect India</strong> athlete account (used on the website, the athlete portal and the Alumni Connect
        India app) at any time. The account and app are run by <strong>{COMPANY.legalName}</strong>.
      </p>

      <h2>1. How to request deletion</h2>
      <ul>
        <li>
          <strong>In the app:</strong> while logged in, open <em>My scholarship</em> (or <em>Contact</em>), tap <em>Request account deletion</em> and
          confirm. Your request goes straight to our support team; no email is needed.
        </li>
        <li>
          <strong>By email:</strong> write to{' '}
          <a href={`mailto:${COMPANY.email}?subject=${subject}&body=${body}`}>{COMPANY.email}</a> from any address, with the subject “Account deletion
          request”, your registered mobile number and, if you know it, your Athlete ID.
        </li>
      </ul>
      <p>
        To protect your account, we check that the request comes from the account holder (for example by contacting your registered mobile number) before
        deleting anything. We acknowledge requests within 2 working days and complete them within 30 days.
      </p>

      <h2>2. What we delete</h2>
      <ul>
        <li>Your login account and active sessions.</li>
        <li>Your athlete profile: personal, academic and sports details, references, and guardian details.</li>
        <li>Documents you uploaded (photos, certificates, ID and medical documents).</li>
        <li>Applications that did not lead to a scholarship, and your notification preferences.</li>
      </ul>

      <h2>3. What we keep, and for how long</h2>
      <p>
        The law requires us to keep some records even after an account is deleted. We keep only these, for the period the law requires (at least 8 years for
        tax and company records), and then delete or anonymise them:
      </p>
      <ul>
        <li>Signed agreements and their signing records.</li>
        <li>Payment records, receipts and GST tax invoices.</li>
        <li>Records of an awarded scholarship needed for those documents.</li>
      </ul>
      <p>
        If you have an <strong>active scholarship</strong>, deleting your account ends our service for it. Please talk to us first so we can explain what that
        means for your scholarship and the university.
      </p>

      <h2>4. Deleting only some data</h2>
      <p>
        You do not have to delete your whole account. You can ask us to delete or correct specific information, such as a document, by writing to the same
        address. See our <Link href="/privacy">Privacy policy</Link> for all your rights.
      </p>

      <CompanyContact />
    </ProsePage>
  );
}
