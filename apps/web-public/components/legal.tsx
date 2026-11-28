import { COMPANY } from '@aci/web-shared';

/** "Who we are / how to reach us" block that closes every legal page. */
export function CompanyContact({ title = 'Contact us' }: { title?: string }) {
  return (
    <>
      <h2>{title}</h2>
      <p>
        <strong>{COMPANY.legalName}</strong>
        <br />
        {COMPANY.addressLines.map((l) => (
          <span key={l}>
            {l}
            <br />
          </span>
        ))}
        Email: <a href={`mailto:${COMPANY.email}`}>{COMPANY.email}</a>
        {COMPANY.phone && (
          <>
            <br />
            Phone: <a href={`tel:${COMPANY.phone.replace(/\s/g, '')}`}>{COMPANY.phone}</a>
          </>
        )}
        <br />
        Support hours: {COMPANY.hours}
        <br />
        CIN: {COMPANY.cin} · GSTIN: {COMPANY.gstin}
      </p>
    </>
  );
}

export const LEGAL_UPDATED = '28 November 2026';
