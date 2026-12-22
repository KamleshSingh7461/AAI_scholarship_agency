/**
 * Company particulars and public copy. Mirrors packages/web-shared/src/company.ts and the public website's home,
 * about and pricing pages (apps/web-public/app); keep them in step when either changes.
 */
export const COMPANY = {
  legalName: 'Alumni Connect India Private Limited',
  brand: 'Alumni Connect India',
  addressLines: ['Ground Floor, Shop No. 06/A, Ambica Darshan Society', 'C.P. Road, Near Station Bus Depo, Kandivali East', 'Mumbai, Maharashtra 400101, India'],
  email: process.env.EXPO_PUBLIC_SUPPORT_EMAIL || 'support@alumniindia.com',
  phone: process.env.EXPO_PUBLIC_SUPPORT_PHONE || '+91 86558 51749',
  /** Our WhatsApp number (connected to the staff WhatsApp inbox), as on the website. The office phone takes calls only. */
  whatsapp: process.env.EXPO_PUBLIC_SUPPORT_WHATSAPP || '+1 555-892-5060',
  hours: 'Monday to Saturday, 10:00 AM to 6:00 PM IST (except public holidays)',
  cin: 'U93190MH2025PTC449922',
  gstin: '27ABDCA0682P1ZA',
  incorporated: '6 June 2025',
  directors: ['Sunny Virendra Bhandarkar', 'Pranav Prakash Prabhu'],
  grievanceOfficer: { name: 'Sunny Virendra Bhandarkar', designation: 'Director' },
} as const;

/** The binding rate is the one shown on each scholarship and accepted when applying. */
export const ADMIN_FEE = { percent: 6, gstPercent: 18 } as const;

export const HOW_IT_WORKS = [
  { title: 'Pick & apply', text: 'Sign up with your mobile number (in India or abroad) and apply free to any scholarship or partner university using one short form.' },
  { title: 'Add documents later', text: 'Upload your ID documents and coach reference when a university is interested, or complete them any time from your profile.' },
  { title: 'Get approved', text: 'Our team verifies your profile and recommends you. The university takes the final decision.' },
  { title: 'Pay and sign', text: 'Once approved, pay our admin fee (a share of the total scholarship value, agreed when you apply) and sign your agreements online. Your scholarship then becomes active.' },
  { title: 'Renew yearly', text: 'Confirm your enrolment and re-sign once a year to keep your scholarship. We remind you on WhatsApp before it is due.' },
];

export const PROMISES = [
  { title: 'The university has the final say.', text: 'We verify every profile and recommend candidates. The university makes the decision; no one can promise you a seat.' },
  { title: 'You see the money before you pay.', text: 'Every scholarship lists what it covers each year (tuition, room, food, other) and who pays for each part.' },
  { title: 'No passwords.', text: 'You log in with a one-time code sent to your WhatsApp or by SMS.' },
  { title: 'Your documents stay private.', text: 'Uploads are stored securely and are visible only to our review team and the university you apply to.' },
];

export const FAQS = [
  { q: 'Who decides whether I get the scholarship?', a: 'The university. Our team verifies your profile and documents and recommends eligible athletes; the partner university makes the final decision on every candidate.' },
  { q: 'Is there a fee to apply?', a: 'No. Applying is free. You pay our admin fee only if a university approves your scholarship: a percentage of the total scholarship value, shown on every scholarship and agreed when you apply, plus GST. No scholarship, no fee.' },
  { q: 'What will I sign?', a: 'Two agreements: the Scholarship Award Agreement and the Athlete Representation Agreement. You sign both online and can download your signed copies any time.' },
  { q: 'Does my scholarship renew automatically?', a: 'No. It is released one academic year at a time. Each year you confirm your enrolment and re-sign. We remind you on WhatsApp 30 days before it is due.' },
  { q: 'I am under 18. Can I apply?', a: 'Yes, if the programme’s age range includes you. We will ask for a parent or guardian’s details as part of your profile.' },
  { q: 'Can athletes outside India register?', a: 'Yes. Choose your country next to your mobile number and we send the code on WhatsApp. The scholarships are at universities in India, and each university decides who can apply.' },
];
