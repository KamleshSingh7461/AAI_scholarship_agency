/**
 * Company particulars shown in every footer and in the legal pages (website and portals). One place to change them.
 * Email / phone can be overridden at build time with NEXT_PUBLIC_SUPPORT_EMAIL / NEXT_PUBLIC_SUPPORT_PHONE.
 */
export const COMPANY = {
  legalName: 'Alumni Connect India Private Limited',
  brand: 'Alumni Connect India',
  addressLines: ['Ground Floor, Shop No. 06/A, Ambica Darshan Society', 'C.P. Road, Near Station Bus Depo, Kandivali East', 'Mumbai, Maharashtra 400101, India'],
  email: process.env.NEXT_PUBLIC_SUPPORT_EMAIL || 'support@alumniindia.com',
  phone: process.env.NEXT_PUBLIC_SUPPORT_PHONE || '+91 86558 51749',
  /** The company's WhatsApp number (the one connected to the staff WhatsApp inbox). The office phone takes calls only. */
  whatsapp: process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP || '+1 555-892-5060',
  /** Support hours shown on the contact page and policies */
  hours: 'Monday to Saturday, 10:00 AM to 6:00 PM IST (except public holidays)',
  cin: 'U93190MH2025PTC449922',
  gstin: '27ABDCA0682P1ZA',
  pan: 'ABDCA0682P',
  incorporated: '6 June 2025',
  directors: ['Sunny Virendra Bhandarkar', 'Pranav Prakash Prabhu'],
  /** Grievance Officer under the Digital Personal Data Protection Act, 2023 and the IT Rules, 2011 */
  grievanceOfficer: { name: 'Sunny Virendra Bhandarkar', designation: 'Director' },
  mapsUrl: 'https://www.google.com/maps/search/?api=1&query=Ambica+Darshan+Society+C.P.+Road+Kandivali+East+Mumbai+400101',
} as const;

/** Admin fee shown in the pricing and refund pages (the binding rate is the one accepted at application). */
export const ADMIN_FEE = { percent: 6, gstPercent: 18 } as const;

/**
 * The message the website's WhatsApp buttons fill in. The staff inbox (notification-service/src/inbox.util.ts,
 * WEBSITE_WA_TEXT) tags chats starting with it "website": change both together.
 */
export const WEBSITE_WA_TEXT = 'Hi Alumni Connect India, I found you on your website and would like to talk to a person.';

/** wa.me link to our WhatsApp number, with a pre-filled message. */
export const whatsappLink = (text: string = WEBSITE_WA_TEXT, phone: string = COMPANY.whatsapp) => `https://wa.me/${phone.replace(/\D/g, '')}?text=${encodeURIComponent(text)}`;

export const companyAddress = (sep = ', ') => COMPANY.addressLines.join(sep);
