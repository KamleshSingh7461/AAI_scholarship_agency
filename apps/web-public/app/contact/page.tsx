import { OG_IMAGE } from '@/lib/seo';
import type { Metadata } from 'next';
import { COMPANY, companyAddress } from '@aci/web-shared';

export const metadata: Metadata = {
  title: 'Contact Us',
  description: 'Contact Alumni Connect India for help with sports scholarships, applications and renewals. Email support@alumniindia.com or call +91 86558 51749. Office in Kandivali East, Mumbai.',
  alternates: { canonical: '/contact' },
  openGraph: { title: 'Contact Us', description: 'Contact Alumni Connect India for help with sports scholarships, applications and renewals. Email support@alumniindia.com or call +91 86558 51749. Office in Kandivali East, Mumbai.', url: '/contact', images: [OG_IMAGE] },
};

const EMAIL = COMPANY.email;
const PHONE = COMPANY.phone;
const WHATSAPP = process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP ?? '';

export default function ContactPage() {
  const channels = [
    { label: 'Email', value: EMAIL, href: `mailto:${EMAIL}` },
    WHATSAPP && { label: 'WhatsApp', value: WHATSAPP, href: `https://wa.me/${WHATSAPP.replace(/\D/g, '')}` },
    PHONE && { label: 'Phone', value: PHONE, href: `tel:${PHONE}` },
  ].filter(Boolean) as { label: string; value: string; href: string }[];
  const office = { label: 'Office', value: companyAddress(', '), href: COMPANY.mapsUrl };

  return (
    <div className="mx-auto max-w-7xl px-4 pb-16 pt-8 sm:px-6 sm:pb-28 sm:pt-12">
      <div className="grid grid-cols-1 gap-6 border-b-2 border-ink pb-10 lg:grid-cols-12 lg:items-end">
        <div className="lg:col-span-8">
          <p className="eyebrow text-brand-600">Athlete support</p>
          <h1 className="display mt-3 text-[clamp(2.8rem,11vw,9rem)]">Talk to us.</h1>
        </div>
        <p className="text-ink/70 lg:col-span-4">
          Questions about a scholarship, your application or your yearly renewal? Include your Athlete ID (for example AC-01042) if you have one — it helps
          us find you faster.
        </p>
      </div>

      <ul>
        {channels.map((c) => (
          <li key={c.label} className="border-b border-ink/15">
            <a href={c.href} className="group grid grid-cols-1 items-baseline gap-x-8 gap-y-2 py-8 transition-[padding] duration-300 hover:pl-3 md:grid-cols-[10rem_minmax(0,1fr)_auto]">
              <span className="eyebrow text-ink/55">{c.label}</span>
              <span className="display break-all text-[clamp(1.9rem,5vw,4rem)] transition-colors group-hover:text-brand-600">{c.value}</span>
              <span className="eyebrow hidden md:inline">
                Open <span className="arrow">→</span>
              </span>
            </a>
          </li>
        ))}
        <li className="border-b border-ink/15">
          <a href={office.href} target="_blank" rel="noopener noreferrer" className="group grid grid-cols-1 items-baseline gap-x-8 gap-y-2 py-8 transition-[padding] duration-300 hover:pl-3 md:grid-cols-[10rem_minmax(0,1fr)_auto]">
            <span className="eyebrow text-ink/55">{office.label}</span>
            <address className="not-italic text-[clamp(1.25rem,2.6vw,2rem)] font-semibold leading-snug transition-colors group-hover:text-brand-600">
              {COMPANY.addressLines.map((l) => (
                <span key={l} className="block">{l}</span>
              ))}
            </address>
            <span className="eyebrow hidden md:inline">
              Map <span className="arrow">→</span>
            </span>
          </a>
        </li>
      </ul>

      <p className="mt-8 text-ink/70">
        <strong className="text-ink">Support hours:</strong> {COMPANY.hours}. We reply to emails within one working day.
      </p>

      <dl className="mt-10 grid grid-cols-1 gap-6 text-sm sm:grid-cols-3">
        <div>
          <dt className="eyebrow text-ink/50">Company</dt>
          <dd className="mt-1 font-semibold">{COMPANY.legalName}</dd>
        </div>
        <div>
          <dt className="eyebrow text-ink/50">CIN</dt>
          <dd className="mt-1 font-semibold tabular-nums">{COMPANY.cin}</dd>
        </div>
        <div>
          <dt className="eyebrow text-ink/50">GSTIN</dt>
          <dd className="mt-1 font-semibold tabular-nums">{COMPANY.gstin}</dd>
        </div>
      </dl>
    </div>
  );
}
