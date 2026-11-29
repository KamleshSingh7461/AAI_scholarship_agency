import { OG_IMAGE } from '@/lib/seo';
import type { Metadata } from 'next';
import Link from 'next/link';
import { COMPANY } from '@aci/web-shared';
import { CompanyContact } from '@/components/legal';
import { ProsePage } from '@/components/prose';

export const metadata: Metadata = {
  title: 'About Us — Sports Scholarship Platform',
  description: 'Alumni Connect India Private Limited helps student-athletes in India win sports scholarships at partner universities and manages them every year until graduation.',
  alternates: { canonical: '/about' },
  openGraph: { title: 'About Us — Sports Scholarship Platform', description: 'Alumni Connect India Private Limited helps student-athletes in India win sports scholarships at partner universities and manages them every year until graduation.', url: '/about', images: [OG_IMAGE] },
};

export default function AboutPage() {
  return (
    <ProsePage eyebrow="About us" title="About Alumni Connect India">
      <p>
        Alumni Connect India is operated by <strong>{COMPANY.legalName}</strong>, a private limited company incorporated in India on {COMPANY.incorporated}{' '}
        and based in Mumbai, Maharashtra. We help talented student-athletes win athletic scholarships at partner universities across India, and we look after
        those scholarships for as long as the athlete studies.
      </p>

      <h2>What we do</h2>
      <ul>
        <li>Partner universities offer athletic scholarships through us each academic year, with the value of every scholarship published upfront.</li>
        <li>Student-athletes create one profile with us, upload their documents and apply to the programmes they are eligible for — free of charge.</li>
        <li>Our team verifies every profile and recommends candidates; the university makes the final decision.</li>
        <li>
          Selected athletes pay a one-time service fee, sign their Scholarship Award Agreement and Athlete Representation Agreement online, and renew every year
          while they study. See <Link href="/pricing">Pricing</Link>.
        </li>
      </ul>

      <h2>Why athletes trust the process</h2>
      <ul>
        <li>Every scholarship shows exactly what it covers, per year, before you apply.</li>
        <li>Applying is free; a fee is payable only if a scholarship is approved, and a GST tax invoice is issued for every payment.</li>
        <li>Secure login with a one-time code on WhatsApp or SMS — no passwords to steal.</li>
        <li>Your documents are stored securely and are visible only to our review team and the university you apply to.</li>
        <li>Agreements are signed electronically with a full audit trail; you can download your signed copies any time.</li>
      </ul>

      <h2>Company information</h2>
      <ul>
        <li>Legal name: {COMPANY.legalName}</li>
        <li>Corporate Identity Number (CIN): {COMPANY.cin}</li>
        <li>GSTIN: {COMPANY.gstin}</li>
        <li>Directors: {COMPANY.directors.join(' and ')}</li>
      </ul>

      <CompanyContact />
    </ProsePage>
  );
}
