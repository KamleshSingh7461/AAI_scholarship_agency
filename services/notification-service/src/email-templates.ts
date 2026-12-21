/**
 * Content of the branded HTML emails, by notification key. Text uses {{var}} from the notification data and
 * *bold*. Any email without an entry here is still sent in the branded layout, built from its plain-text body.
 */
export interface EmailDef {
  key: string;
  tone?: 'award' | 'action' | 'success' | 'warning' | 'info';
  /** Small line above the title, instead of the tone's own */
  label?: string;
  /** Inbox preview line */
  preheader: string;
  title: string;
  /** false: no "Dear …" line */
  greeting?: false;
  intro: string[];
  /** [label, value, is it a code?], shown large */
  highlight?: [string, string, boolean?];
  /** [label, value, emphasise?] — rows whose value is empty are left out */
  rows?: [string, string, boolean?][];
  /** Name of the attached PDF */
  attached?: string;
  /** "What happens next", numbered */
  steps?: string[];
  outro?: string[];
  /** Button to a page of the athlete portal, or of the staff and university portal */
  cta?: { label: string; path: string; portal?: 'admin' };
}

export const EMAIL_TEMPLATES: EmailDef[] = [
  {
    key: 'otp',
    tone: 'info',
    label: 'Secure login',
    preheader: 'Your code works for {{minutes}} minutes.',
    title: 'Your login code',
    greeting: false,
    intro: ['Type this code to log in to the staff & university portal.'],
    highlight: ['Works for {{minutes}} minutes', '{{code}}', true],
    outro: ['*Never share this code.* Our team will never ask you for it. If you did not try to log in, you can ignore this email.'],
  },
  {
    key: 'profile_submitted',
    tone: 'success',
    label: 'Profile received',
    preheader: 'Our team is now checking your details and documents.',
    title: 'We have received your profile',
    intro: ['Thank you for sending your athlete profile. Our team is now checking your details and documents.'],
    rows: [
      ['Athlete ID', '{{athleteCode}}', true],
      ['Status', 'Being checked'],
    ],
    steps: ['Our team checks your details and documents.', 'If something needs a correction, we tell you exactly what to change.', 'We let you know as soon as the check is complete.'],
    cta: { label: 'View your profile', path: 'profile' },
  },
  {
    key: 'agreements_ready',
    tone: 'award',
    preheader: '{{universityName}} has approved your scholarship. Please sign by {{deadline}}.',
    title: 'Congratulations. Your scholarship is approved.',
    intro: ['*{{universityName}}* has approved your sports scholarship. Please review and sign your agreements by the date below to accept it.'],
    highlight: ['Total scholarship value', '{{totalValue}}'],
    rows: [
      ['University', '{{universityName}}'],
      ['Programme', '{{programName}}'],
      ['Duration', '{{durationYears}} academic years'],
      ['Award No.', '{{awardNo}}'],
      ['Sign by', '{{deadline}}', true],
    ],
    steps: [
      'Read and sign the *Scholarship Award Agreement* and the *Athlete Representation Agreement* online. We send a one-time code to your mobile number.',
      'Pay the admin fee.',
      'Your scholarship becomes active.',
    ],
    cta: { label: 'Review and sign', path: 'agreements' },
  },
  {
    key: 'renewal_reminder',
    tone: 'warning',
    label: 'Renewal due',
    preheader: 'Your Year {{yearNumber}} scholarship renewal is due on {{dueDate}}.',
    title: 'Time to renew for Year {{yearNumber}}',
    intro: ['Your scholarship is renewed one academic year at a time. The renewal for your next year is now due.'],
    highlight: ['Please renew by', '{{dueDate}}'],
    steps: ['Complete your registration for the new academic year.', 'Sign the renewal agreements online.', 'Your scholarship continues without a break.'],
    cta: { label: 'Renew now', path: 'renewals' },
  },
  {
    key: 'award_suspended',
    tone: 'warning',
    preheader: 'Your scholarship {{awardNo}} is suspended. Here is how to restore it.',
    title: 'Your scholarship is suspended',
    intro: ['Your scholarship has been suspended for the reason below.'],
    rows: [
      ['Award No.', '{{awardNo}}'],
      ['Reason', '{{reason}}', true],
    ],
    outro: ['To restore it, complete your pending renewal in the athlete portal, or write to our support team. We will be glad to help.'],
    cta: { label: 'View your renewals', path: 'renewals' },
  },
  {
    key: 'payment_receipt',
    tone: 'success',
    label: 'Payment received',
    preheader: 'We have received your payment of ₹{{amount}}.',
    title: 'Thank you for your payment',
    intro: ['We have received your payment and added it to your account.'],
    highlight: ['Amount received', '₹{{amount}}'],
    rows: [
      ['For', '{{purposeLabel}}'],
      ['Reference', '{{orderNo}}'],
    ],
    outro: ['For the scholarship admin fee and the athlete membership, your GST tax invoice comes in a separate email.'],
    cta: { label: 'View your payments', path: 'payments' },
  },
  {
    key: 'tax_invoice',
    tone: 'success',
    label: 'Tax invoice',
    preheader: 'GST tax invoice {{invoiceNo}} for ₹{{total}} is attached.',
    title: 'Your GST tax invoice',
    intro: ['Thank you for your payment. Here is the GST tax invoice for your scholarship admin fee.'],
    highlight: ['Invoice total', '₹{{total}}'],
    rows: [
      ['Invoice No.', '{{invoiceNo}}'],
      ['Invoice date', '{{invoiceDate}}'],
      ['Scholarship', '{{awardNo}}'],
      ['University', '{{universityName}}'],
      ['Taxable value', '₹{{taxable}}'],
      ['GST', '₹{{tax}}'],
    ],
    attached: 'Tax invoice {{invoiceNo}}',
    outro: ['You can download it again at any time from the Documents section of your athlete portal.'],
    cta: { label: 'Open your documents', path: 'documents' },
  },
  {
    key: 'membership_invoice',
    tone: 'success',
    label: 'Tax invoice',
    preheader: 'GST tax invoice {{invoiceNo}} for ₹{{total}} is attached.',
    title: 'Your membership tax invoice',
    intro: ['Thank you for your payment. Here is the GST tax invoice for your athlete membership.'],
    highlight: ['Invoice total', '₹{{total}}'],
    rows: [
      ['Invoice No.', '{{invoiceNo}}'],
      ['Invoice date', '{{invoiceDate}}'],
      ['Membership', '{{membershipNo}}'],
      ['Taxable value', '₹{{taxable}}'],
      ['GST', '₹{{tax}}'],
    ],
    attached: 'Tax invoice {{invoiceNo}}',
    outro: ['You can download it again at any time from the Membership page of your athlete portal.'],
    cta: { label: 'Open your membership', path: 'membership' },
  },
  {
    key: 'agreement_signed',
    tone: 'success',
    label: 'Signed',
    preheader: 'Your signed {{agreementName}} is attached.',
    title: 'Your agreement is signed',
    intro: ['Thank you. Your agreement is signed, and your own copy is attached.'],
    rows: [
      ['Agreement', '{{agreementName}}'],
      ['Signed on', '{{signedOn}}'],
    ],
    attached: '{{agreementName}}',
    outro: ['You can download all your signed agreements at any time from your athlete portal.'],
    cta: { label: 'View your agreements', path: 'agreements' },
  },
  {
    key: 'referral_code',
    tone: 'success',
    label: 'Referral programme',
    preheader: 'Your referral code is {{code}}. Every athlete who signs up with it is credited to you.',
    title: 'Your personal referral code',
    intro: ['This is your personal referral code. Share the code, or one of your links, with athletes. Every athlete who signs up with it is credited to you.'],
    highlight: ['Your code', '{{code}}', true],
    rows: [
      ['Team', '{{team}}'],
      ['Sign-up link', '{{signupLink}}'],
      ['Website link', '{{websiteLink}}'],
      ['Your dashboard (log in with your mobile number)', '{{dashboardUrl}}'],
    ],
    outro: ['Athletes can also type the code in the *Referral code* box when they create their account.'],
    cta: { label: 'Open my sign-up link', path: 'login?signup=1&ref={{code}}' },
  },
  {
    key: 'university_new_application',
    tone: 'action',
    label: 'Decision needed',
    preheader: 'We have checked the athlete. Please approve or reject the application.',
    title: 'An athlete is waiting for your decision',
    intro: ['We have checked an athlete and sent the application to *{{universityName}}*.'],
    rows: [['Application', '{{reference}}', true]],
    steps: ['Look at the profile and the documents.', 'Approve or reject the application.', 'After an approval we confirm it, and the athlete gets the agreements to sign.'],
    cta: { label: 'Review the application', path: 'applications', portal: 'admin' },
  },
  {
    key: 'university_approval_returned',
    tone: 'warning',
    label: 'Please check again',
    preheader: 'We could not confirm your approval of {{reference}} yet.',
    title: 'Your approval needs a correction',
    intro: ['We could not confirm your approval yet. The reason is shown on the application. Please correct it and approve again.'],
    rows: [['Application', '{{reference}}', true]],
    cta: { label: 'Open the application', path: 'applications', portal: 'admin' },
  },
  {
    key: 'university_new_request',
    tone: 'action',
    label: 'New athlete request',
    preheader: 'We have checked the profile. Tell us if you are interested.',
    title: 'An athlete would like to join you',
    intro: ['An athlete has asked for *{{universityName}}*, and we have checked the profile. Please look at the summary and tell us if you are interested.'],
    rows: [['Reference', '{{reference}}', true]],
    cta: { label: 'See the athlete', path: 'athlete-requests', portal: 'admin' },
  },
  {
    key: 'university_item_approved',
    tone: 'success',
    label: 'Approved',
    preheader: 'Your changes are now on the public website.',
    title: 'Your changes are live',
    intro: ['We have approved your changes. They are now on the public website.'],
    rows: [['Approved', '{{reference}}']],
    cta: { label: 'Open the portal', path: '', portal: 'admin' },
  },
  {
    key: 'university_item_returned',
    tone: 'warning',
    label: 'Please correct',
    preheader: 'Something needs a correction before we can publish it.',
    title: 'A small correction is needed',
    intro: ['We looked at your changes and need something corrected first. The portal shows what to change.'],
    rows: [['Sent back', '{{reference}}']],
    cta: { label: 'Open the portal', path: '', portal: 'admin' },
  },
  {
    key: 'university_request_staff',
    tone: 'action',
    label: 'New application',
    preheader: '{{athleteName}} has applied to {{universityName}}.',
    title: 'New application to a university',
    greeting: false,
    intro: ['*{{athleteName}}* has applied to *{{universityName}}*.'],
    rows: [
      ['Athlete', '{{athleteName}}'],
      ['Athlete ID', '{{athleteCode}}'],
      ['Sport', '{{sport}}'],
      ['University', '{{universityName}}'],
    ],
    cta: { label: 'Open the request', path: 'university-requests', portal: 'admin' },
  },
  {
    key: 'account_deletion_requested',
    tone: 'warning',
    label: 'Account deletion',
    preheader: 'To be completed within 30 days.',
    title: 'Request to delete an account',
    greeting: false,
    intro: ['This request was made in the app.'],
    rows: [
      ['Name', '{{name}}'],
      ['Mobile', '{{phone}}'],
      ['Email', '{{email}}'],
      ['Role', '{{role}}'],
      ['User ID', '{{userId}}'],
      ['Requested at', '{{requestedAt}}'],
      ['Reason', '{{reason}}'],
    ],
    steps: ['Confirm with the account holder on their registered number.', 'Delete the account within 30 days, as promised on {{publicSiteUrl}}/delete-account.', 'Keep the records that the law requires.'],
  },
];

export const EMAIL_BY_KEY = new Map(EMAIL_TEMPLATES.map((t) => [t.key, t]));
