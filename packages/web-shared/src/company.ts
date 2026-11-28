/**
 * Company particulars shown in every footer (website and portals). One place to change them.
 * Email / phone can be overridden at build time with NEXT_PUBLIC_SUPPORT_EMAIL / NEXT_PUBLIC_SUPPORT_PHONE.
 */
export const COMPANY = {
  legalName: 'Alumni Connect India Private Limited',
  brand: 'Alumni Connect India',
  addressLines: ['Ground Floor, Shop No. 06/A, Ambica Darshan Society', 'C.P. Road, Near Station Bus Depo, Kandivali East', 'Mumbai, Maharashtra 400101, India'],
  email: process.env.NEXT_PUBLIC_SUPPORT_EMAIL || 'support@alumniindia.com',
  phone: process.env.NEXT_PUBLIC_SUPPORT_PHONE || '',
  cin: 'U93190MH2025PTC449922',
  gstin: '27ABDCA0682P1ZA',
  mapsUrl: 'https://www.google.com/maps/search/?api=1&query=Ambica+Darshan+Society+C.P.+Road+Kandivali+East+Mumbai+400101',
} as const;

export const companyAddress = (sep = ', ') => COMPANY.addressLines.join(sep);
