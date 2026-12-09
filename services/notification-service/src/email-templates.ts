/**
 * Content of the branded HTML emails, by notification key. Text uses {{var}} from the notification data and
 * *bold*. Any email without an entry here is still sent in the branded layout, built from its plain-text body.
 */
export interface EmailDef {
  key: string;
  tone?: 'action' | 'success' | 'warning' | 'info';
  /** Inbox preview line */
  preheader: string;
  title: string;
  intro: string[];
  /** [label, value, emphasise?] — rows whose value is empty are left out */
  rows?: [string, string, boolean?][];
  outro?: string[];
  /** Button to a page of the athlete portal, or with `url` to any address (filled from the data, not encoded) */
  cta?: { label: string; path: string; url?: boolean };
}

export const EMAIL_TEMPLATES: EmailDef[] = [
  {
    key: 'profile_submitted',
    tone: 'info',
    preheader: 'We have received your athlete profile and our team is reviewing your documents.',
    title: 'Athlete profile received',
    intro: ['Thank you for submitting your athlete profile. Our team is now reviewing your details and documents.'],
    rows: [
      ['Athlete ID', '{{athleteCode}}'],
      ['Status', 'Under review'],
    ],
    outro: ['We will let you know as soon as the review is complete. If anything needs to be corrected, we will tell you exactly what to update.'],
    cta: { label: 'View your profile', path: 'profile' },
  },
  {
    key: 'agreements_ready',
    tone: 'action',
    preheader: 'Congratulations! Please sign your scholarship agreements by {{deadline}} to accept the award.',
    title: 'Your scholarship has been approved',
    intro: ['Congratulations! *{{universityName}}* has approved your athletic scholarship. To accept it, please review and sign your two agreements before the deadline.'],
    rows: [
      ['Award No.', '{{awardNo}}'],
      ['University', '{{universityName}}'],
      ['Programme', '{{programName}}'],
      ['Duration', '{{durationYears}} academic years'],
      ['Total scholarship value', '{{totalValue}}', true],
      ['Sign by', '{{deadline}}', true],
    ],
    outro: [
      'You will sign the *Scholarship Award Agreement* and the *Athlete Representation Agreement* online, with a one-time code sent to your mobile number.',
      'Your scholarship becomes active once both agreements are signed and the admin fee is paid.',
    ],
    cta: { label: 'Review and sign agreements', path: 'agreements' },
  },
  {
    key: 'renewal_reminder',
    tone: 'warning',
    preheader: 'Your Year {{yearNumber}} scholarship renewal is due on {{dueDate}}.',
    title: 'Your scholarship renewal is due',
    intro: ['Your scholarship is renewed one academic year at a time. Your renewal for the next year is now due.'],
    rows: [
      ['Renewal for', 'Year {{yearNumber}}'],
      ['Due date', '{{dueDate}}', true],
    ],
    outro: ['Please complete the annual registration and sign the renewal agreements before the due date to continue receiving your scholarship without interruption.'],
    cta: { label: 'Complete your renewal', path: 'renewals' },
  },
  {
    key: 'award_suspended',
    tone: 'warning',
    preheader: 'Your scholarship {{awardNo}} has been suspended.',
    title: 'Your scholarship has been suspended',
    intro: ['We are writing to let you know that your scholarship has been suspended.'],
    rows: [
      ['Award No.', '{{awardNo}}'],
      ['Reason', '{{reason}}'],
    ],
    outro: ['To restore your scholarship, please complete your pending renewal in the athlete portal or contact our support team, who will be glad to help.'],
    cta: { label: 'View your renewals', path: 'renewals' },
  },
  {
    key: 'payment_receipt',
    tone: 'success',
    preheader: 'We have received your payment of ₹{{amount}}.',
    title: 'Payment received',
    intro: ['Thank you. We have received your payment and recorded it against your account.'],
    rows: [
      ['Amount', '₹{{amount}}', true],
      ['Towards', '{{purposeLabel}}'],
      ['Reference', '{{orderNo}}'],
    ],
    outro: ['For the scholarship admin fee and the athlete membership, your GST tax invoice is sent in a separate email.'],
    cta: { label: 'View your payments', path: 'payments' },
  },
  {
    key: 'tax_invoice',
    tone: 'success',
    preheader: 'GST tax invoice {{invoiceNo}} for ₹{{total}} is attached.',
    title: 'Your GST tax invoice',
    intro: ['Thank you for your payment. Your GST tax invoice for the scholarship admin fee is attached to this email as a PDF.'],
    rows: [
      ['Invoice No.', '{{invoiceNo}}'],
      ['Invoice date', '{{invoiceDate}}'],
      ['Scholarship', '{{awardNo}}'],
      ['University', '{{universityName}}'],
      ['Taxable value', '₹{{taxable}}'],
      ['GST', '₹{{tax}}'],
      ['Invoice total', '₹{{total}}', true],
    ],
    outro: ['Please keep this invoice for your records. You can download it again at any time from the Documents section of your athlete portal.'],
    cta: { label: 'Open your documents', path: 'documents' },
  },
  {
    key: 'membership_invoice',
    tone: 'success',
    preheader: 'GST tax invoice {{invoiceNo}} for ₹{{total}} is attached.',
    title: 'Your membership tax invoice',
    intro: ['Thank you for your payment. Your GST tax invoice for the athlete membership is attached to this email as a PDF.'],
    rows: [
      ['Invoice No.', '{{invoiceNo}}'],
      ['Invoice date', '{{invoiceDate}}'],
      ['Membership', '{{membershipNo}}'],
      ['Taxable value', '₹{{taxable}}'],
      ['GST', '₹{{tax}}'],
      ['Invoice total', '₹{{total}}', true],
    ],
    outro: ['Please keep this invoice for your records. You can download it again at any time from the Membership page of your athlete portal.'],
    cta: { label: 'Open your membership', path: 'membership' },
  },
  {
    key: 'agreement_signed',
    tone: 'success',
    preheader: 'Your signed {{agreementName}} is attached.',
    title: 'Agreement signed',
    intro: ['Your agreement has been signed successfully. The signed copy is attached to this email as a PDF for your records.'],
    rows: [
      ['Agreement', '{{agreementName}}'],
      ['Signed on', '{{signedOn}}'],
    ],
    outro: ['You can download all your signed agreements at any time from your athlete portal.'],
    cta: { label: 'View your agreements', path: 'agreements' },
  },
  {
    key: 'referral_code',
    tone: 'success',
    preheader: 'Your referral code is {{code}}. Share it with athletes and every sign-up is credited to you.',
    title: 'Your referral code',
    intro: ['Here is your personal *Alumni Connect India* referral code. Share the code, or one of your links, with athletes. Every athlete who signs up with it is credited to you.'],
    rows: [
      ['Referral code', '{{code}}', true],
      ['Team', '{{team}}'],
      ['Sign-up link', '{{signupLink}}'],
      ['Website link', '{{websiteLink}}'],
      ['Your dashboard (sign in with your mobile number)', '{{dashboardUrl}}'],
    ],
    outro: ['Athletes can also type the code in the *Referral code* box when they create their account.'],
    cta: { label: 'Open my sign-up link', path: 'login?signup=1&ref={{code}}' },
  },
  {
    key: 'university_access',
    tone: 'success',
    preheader: 'You can now manage {{universityName}} on the Alumni Connect India university portal.',
    title: 'Your university portal access',
    intro: [
      'You have been added as a point of contact for *{{universityName}}* on the *Alumni Connect India* university portal. From there you can follow athletes and applications, confirm scholarship awards and keep your university profile up to date.',
    ],
    rows: [
      ['University', '{{universityName}}', true],
      ['Portal', '{{universityPortalUrl}}'],
      ['Sign in with', '{{loginWith}}'],
    ],
    outro: ['A one-time code is sent to you each time you sign in; there is no password. If you were not expecting this, please ignore this email.'],
    cta: { label: 'Open the university portal', path: '{{universityPortalUrl}}/login', url: true },
  },
];

export const EMAIL_BY_KEY = new Map(EMAIL_TEMPLATES.map((t) => [t.key, t]));

/** A CTA's address: a page of the athlete portal (values URL-encoded), or with `url` a whole address from the data. */
export function ctaHref(cta: { path: string; url?: boolean }, studentPortalUrl: string, vars: Record<string, unknown>): string {
  const filled = cta.path.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k: string) => (cta.url ? String(vars[k] ?? '') : encodeURIComponent(String(vars[k] ?? ''))));
  return cta.url ? filled : `${studentPortalUrl}/${filled}`;
}
