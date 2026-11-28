import clsx from 'clsx';
import { COMPANY, companyAddress } from './company';

/** Compact company footer for the athlete, staff and university portals. Links go to the public website. */
export function PortalFooter({ siteUrl, className }: { siteUrl?: string; className?: string }) {
  const site = (siteUrl ?? '').replace(/\/$/, '');
  const links = site
    ? [
        { href: `${site}/contact`, label: 'Contact' },
        { href: `${site}/terms`, label: 'Terms' },
        { href: `${site}/privacy`, label: 'Privacy policy' },
        { href: `${site}/refund-policy`, label: 'Refund policy' },
      ]
    : [];
  return (
    <footer className={clsx('mt-16 border-t border-slate-200 pt-6 pb-2 text-xs leading-relaxed text-slate-500 print:hidden', className)}>
      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <address className="not-italic">
          <p className="font-semibold text-slate-700">{COMPANY.legalName}</p>
          <p>{companyAddress(', ')}</p>
          <p className="mt-1">
            <a href={`mailto:${COMPANY.email}`} className="font-medium text-slate-700 underline-offset-2 hover:underline">
              {COMPANY.email}
            </a>
            {COMPANY.phone && (
              <>
                <span className="px-1.5 text-slate-300">|</span>
                <a href={`tel:${COMPANY.phone.replace(/\s/g, '')}`} className="font-medium text-slate-700 underline-offset-2 hover:underline">
                  {COMPANY.phone}
                </a>
              </>
            )}
          </p>
        </address>
        {links.length > 0 && (
          <nav aria-label="Company" className="flex flex-wrap gap-x-5 gap-y-1 md:justify-end">
            {links.map((l) => (
              <a key={l.href} href={l.href} className="font-medium text-slate-600 underline-offset-2 hover:text-slate-900 hover:underline">
                {l.label}
              </a>
            ))}
          </nav>
        )}
      </div>
      <p className="mt-4 tabular-nums text-slate-400">
        © {new Date().getFullYear()} {COMPANY.legalName}. All rights reserved. <span className="px-1 text-slate-300">|</span> CIN {COMPANY.cin}{' '}
        <span className="px-1 text-slate-300">|</span> GSTIN {COMPANY.gstin}
      </p>
    </footer>
  );
}
