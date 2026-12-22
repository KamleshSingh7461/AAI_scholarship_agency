/**
 * WhatsApp message templates (Meta "Utility" category), one per notification. This file is the single source for
 * both submitting the templates to Meta (`node dist/wa-templates.cli.js sync`) and sending them.
 *
 * Rules Meta enforces: header text ≤ 60 chars, no emoji/variables in headers here; body ≤ 1024 chars and must not
 * start or end with a variable; footer ≤ 60 chars; URL buttons have a fixed base and one variable suffix.
 * Until Meta approves a template, sends fall back to the generic `aci_notification` template.
 */
export interface WaTemplateDef {
  /** Notification template key (notification_templates.key) */
  key: string;
  /** Template name on Meta */
  name: string;
  header?: { text: string } | { document: true };
  body: string;
  /** Notification variables that fill {{1}}, {{2}}, ... in order */
  params: string[];
  /** Button opening a portal page: base URL + path (the dynamic suffix; `{{var}}` in it is filled from the notification data) */
  button?: { text: string; portal: 'student' | 'admin'; path: string };
  /** Optional second button to a fixed page of the public website (no parameter at send time) */
  siteButton?: { text: string; path: string };
  /** Example values for Meta's review, by variable name ({{studentWebUrl}} in a value becomes the athlete portal address) */
  samples: Record<string, string>;
  /** Meta category; notifications are UTILITY */
  category?: 'UTILITY' | 'MARKETING';
  /** Quick-reply button, e.g. "Stop promotions" (a tap opts the person out of broadcasts) */
  quickReply?: string;
}

export const WA_FOOTER = 'Alumni Connect India Private Limited';

export const WA_TEMPLATES: WaTemplateDef[] = [
  {
    key: 'welcome',
    name: 'aci_welcome_athlete',
    header: { text: 'Your athlete account is ready' },
    body:
      'Welcome to *Alumni Connect India*! 👋\n\n' +
      'Your athlete account has been created. Here is how to get started:\n\n' +
      '1️⃣ Complete your athlete profile\n' +
      '2️⃣ Upload your documents (photo, ID, date-of-birth and address proof)\n' +
      '3️⃣ Submit your profile for review\n\n' +
      'Once your profile is approved, you can apply for sports scholarships at our partner universities. If you need any help, write to us at support@alumniindia.com.',
    params: [],
    button: { text: 'Complete my profile', portal: 'student', path: 'onboarding' },
    siteButton: { text: 'Contact support', path: 'contact' },
    samples: {},
  },
  {
    key: 'profile_submitted',
    name: 'aci_profile_received',
    header: { text: 'Athlete profile received' },
    body: 'Dear {{1}},\n\nWe have received your athlete profile.\n\n*Athlete ID:* {{2}}\n*Status:* Under review\n\nOur team is reviewing your documents and will update you once the review is complete.',
    params: ['name', 'athleteCode'],
    button: { text: 'View profile', portal: 'student', path: 'profile' },
    samples: { name: 'Kamlesh Singh', athleteCode: 'AC-00003' },
  },
  {
    key: 'profile_reviewed',
    name: 'aci_profile_reviewed',
    header: { text: 'Profile review complete' },
    body: 'Dear {{1}},\n\nThe review of your athlete profile is complete.\n\n*Result:* {{2}}\n*Remarks:* {{3}}\n\nPlease log in to your athlete portal for the details.',
    params: ['name', 'status', 'remarks'],
    button: { text: 'View profile', portal: 'student', path: 'profile' },
    samples: { name: 'Kamlesh Singh', status: 'Verified', remarks: 'All documents are in order' },
  },
  {
    key: 'university_request_received',
    name: 'aci_university_request_received',
    header: { text: 'Application received' },
    body: 'Dear {{1}},\n\nWe have received your application to *{{2}}*.\n\nOur team will check it and message you here.',
    params: ['name', 'universityName'],
    button: { text: 'Track application', portal: 'student', path: 'applications' },
    samples: { name: 'Kamlesh Singh', universityName: 'IES University, Bhopal' },
  },
  {
    // Confirms the application and asks for what is missing; also the reminder (at most 3 messages in all)
    key: 'university_request_documents',
    name: 'aci_university_request_documents',
    header: { text: 'Documents needed' },
    body: 'Dear {{1}},\n\nWe have your application to *{{2}}*. To process it, we still need:\n\n*{{3}}*\n\nPlease add this in your athlete portal, so our team can check it and send your application to the university.',
    params: ['name', 'universityName', 'missing'],
    button: { text: 'Add my documents', portal: 'student', path: 'onboarding' },
    samples: { name: 'Kamlesh Singh', universityName: 'IES University, Bhopal', missing: 'Government ID, Date of birth proof, Address proof' },
  },
  {
    key: 'university_request_sent',
    name: 'aci_university_request_sent',
    header: { text: 'Application sent' },
    body: 'Dear {{1}},\n\nOur team has checked your profile and sent your application to *{{2}}*.\n\nWe will message you here when the university replies.',
    params: ['name', 'universityName'],
    button: { text: 'Track application', portal: 'student', path: 'applications' },
    samples: { name: 'Kamlesh Singh', universityName: 'IES University, Bhopal' },
  },
  {
    key: 'university_request_interested',
    name: 'aci_university_request_interested',
    header: { text: 'Application update' },
    body: 'Dear {{1}},\n\n*{{2}}* is interested in your application.\n\n*Next step:* {{3}}\n\nPlease log in to your athlete portal to continue.',
    params: ['name', 'universityName', 'nextStep'],
    button: { text: 'Open my profile', portal: 'student', path: 'onboarding' },
    samples: { name: 'Kamlesh Singh', universityName: 'IES University, Bhopal', nextStep: 'Upload your ID documents and add one reference.' },
  },
  {
    key: 'application_confirm',
    name: 'aci_application_confirm',
    header: { text: 'Confirm your application' },
    body: 'Dear {{1}},\n\nYour scholarship application to *{{2}}* is ready.\n\n*Programme:* {{3}}\n\nBefore we send it to the university, please choose your course and read and accept the admin fee terms.',
    params: ['name', 'universityName', 'programName'],
    button: { text: 'Confirm application', portal: 'student', path: 'applications/{{applicationId}}' },
    samples: { name: 'Kamlesh Singh', universityName: 'IES University, Bhopal', programName: 'Sports scholarship (3-Year)', applicationId: '3f0c1f0e-6f0e-4d5b-9b0a-2f1f6f1d2c3b' },
  },
  {
    key: 'university_request_not_selected',
    name: 'aci_university_request_not_selected',
    header: { text: 'Application update' },
    body: 'Dear {{1}},\n\nYour application to *{{2}}* was not selected this time.\n\nYou can apply to other universities from your athlete portal.',
    params: ['name', 'universityName'],
    button: { text: 'View universities', portal: 'student', path: 'programs' },
    samples: { name: 'Kamlesh Singh', universityName: 'IES University, Bhopal' },
  },
  {
    key: 'application_submitted',
    name: 'aci_application_received',
    header: { text: 'Application received' },
    body: 'Dear {{1}},\n\nWe have received your scholarship application.\n\n*Application No.:* {{2}}\n\nWe will keep you updated as it is reviewed.',
    params: ['name', 'applicationNo'],
    button: { text: 'Track application', portal: 'student', path: 'applications' },
    samples: { name: 'Kamlesh Singh', applicationNo: 'APP-2026-J3G4V8' },
  },
  {
    key: 'application_forwarded',
    name: 'aci_application_shortlisted',
    header: { text: 'Application shortlisted' },
    body: 'Dear {{1}},\n\nYour application *{{2}}* has been shortlisted and forwarded to the university for its final decision.\n\nWe will inform you as soon as the university responds.',
    params: ['name', 'applicationNo'],
    button: { text: 'Track application', portal: 'student', path: 'applications' },
    samples: { name: 'Kamlesh Singh', applicationNo: 'APP-2026-J3G4V8' },
  },
  {
    key: 'application_rejected',
    name: 'aci_application_not_approved',
    header: { text: 'Application update' },
    body: 'Dear {{1}},\n\nYour application *{{2}}* was not approved this time.\n\n*Note:* {{3}}\n\nYou can apply to other open scholarship programmes from your athlete portal.',
    params: ['name', 'applicationNo', 'note'],
    button: { text: 'View programmes', portal: 'student', path: 'programs' },
    samples: { name: 'Kamlesh Singh', applicationNo: 'APP-2026-J3G4V8', note: 'Seats for this programme are full' },
  },
  {
    key: 'application_expired',
    name: 'aci_application_expired',
    header: { text: 'Application expired' },
    body: 'Dear {{1}},\n\nYour application *{{2}}* has expired because the agreements were not signed within the deadline.\n\nIf you believe this is a mistake, please write to us at support@alumniindia.com.',
    params: ['name', 'applicationNo'],
    samples: { name: 'Kamlesh Singh', applicationNo: 'APP-2026-J3G4V8' },
  },
  {
    key: 'agreements_ready',
    name: 'aci_scholarship_awarded',
    header: { text: 'Scholarship awarded' },
    body: 'Dear {{1}},\n\nCongratulations! {{2}} has approved your athletic scholarship.\n\n*Award No.:* {{3}}\n*Programme:* {{4}}\n*Total value:* {{5}}\n\nPlease sign your Scholarship Award Agreement and Athlete Representation Agreement by *{{6}}* to accept the award.',
    params: ['name', 'universityName', 'awardNo', 'programName', 'totalValue', 'deadline'],
    button: { text: 'Sign agreements', portal: 'student', path: 'agreements' },
    samples: {
      name: 'Kamlesh Singh',
      universityName: 'Lovely Professional University',
      awardNo: 'AWD-2026-QZPZYG',
      programName: 'LPU Sports Scholarship (4-Year)',
      totalValue: '₹4,00,000',
      deadline: '12 Dec 2026',
    },
  },
  {
    key: 'agreement_reminder',
    name: 'aci_signature_reminder',
    header: { text: 'Signature pending' },
    body: 'Dear {{1}},\n\nThis is a reminder that your *{{2}}* is awaiting your signature.\n\nPlease sign it in your athlete portal to avoid any delay to your scholarship.',
    params: ['name', 'agreementName'],
    button: { text: 'Sign now', portal: 'student', path: 'agreements' },
    samples: { name: 'Kamlesh Singh', agreementName: 'Athlete Representation Agreement' },
  },
  {
    key: 'agency_fee_due',
    name: 'aci_admin_fee_due',
    header: { text: 'Admin fee due' },
    body: 'Dear {{1}},\n\nYour scholarship *{{2}}* at {{3}} has been approved. Please pay the admin fee to activate it.\n\n*Admin fee ({{4}}%):* ₹{{5}}\n*GST ({{6}}%):* ₹{{7}}\n*Total payable:* ₹{{8}}\n\nA GST tax invoice will be issued as soon as the payment is received.',
    params: ['name', 'awardNo', 'universityName', 'feePct', 'base', 'gstPct', 'tax', 'total'],
    button: { text: 'Pay now', portal: 'student', path: 'applications' },
    samples: {
      name: 'Kamlesh Singh',
      awardNo: 'AWD-2026-QZPZYG',
      universityName: 'Lovely Professional University',
      feePct: '6',
      base: '24,000.00',
      gstPct: '18',
      tax: '4,320.00',
      total: '28,320.00',
    },
  },
  {
    key: 'award_activated',
    name: 'aci_scholarship_active',
    header: { text: 'Scholarship active' },
    body: 'Dear {{1}},\n\nYour scholarship *{{2}}* at {{3}} is now active.\n\nPlease remember that the scholarship must be renewed every academic year by completing the annual registration and signing the renewal agreements.',
    params: ['name', 'awardNo', 'universityName'],
    button: { text: 'View scholarship', portal: 'student', path: 'applications' },
    samples: { name: 'Kamlesh Singh', awardNo: 'AWD-2026-QZPZYG', universityName: 'Lovely Professional University' },
  },
  {
    key: 'renewal_reminder',
    name: 'aci_renewal_due',
    header: { text: 'Scholarship renewal due' },
    body: 'Dear {{1}},\n\nYour scholarship renewal for *Year {{2}}* is due on *{{3}}*.\n\nPlease complete the annual registration and sign the renewal agreements before the due date to continue receiving your scholarship.',
    params: ['name', 'yearNumber', 'dueDate'],
    button: { text: 'Renew now', portal: 'student', path: 'renewals' },
    samples: { name: 'Kamlesh Singh', yearNumber: '2', dueDate: '1 Jul 2027' },
  },
  {
    key: 'renewal_open',
    name: 'aci_renewal_forms_ready',
    header: { text: 'Renewal forms ready' },
    body: 'Dear {{1}},\n\nYour renewal forms for *Year {{2}}* are now available.\n\nPlease complete the registration and sign the renewal agreements by *{{3}}* to continue receiving your scholarship.',
    params: ['name', 'yearNumber', 'deadline'],
    button: { text: 'Renew now', portal: 'student', path: 'renewals' },
    samples: { name: 'Kamlesh Singh', yearNumber: '2', deadline: '15 Jul 2027' },
  },
  {
    key: 'renewal_done',
    name: 'aci_renewal_complete',
    header: { text: 'Renewal complete' },
    body: 'Dear {{1}},\n\nYour scholarship has been renewed for *Year {{2}}* (academic year {{3}}).\n\nThank you for completing your renewal on time.',
    params: ['name', 'yearNumber', 'academicYear'],
    samples: { name: 'Kamlesh Singh', yearNumber: '2', academicYear: '2027-28' },
  },
  {
    key: 'award_suspended',
    name: 'aci_scholarship_suspended',
    header: { text: 'Scholarship suspended' },
    body: 'Dear {{1}},\n\nYour scholarship *{{2}}* has been suspended.\n\n*Reason:* {{3}}\n\nPlease complete your pending renewal or write to us at support@alumniindia.com to restore it.',
    params: ['name', 'awardNo', 'reason'],
    button: { text: 'View renewals', portal: 'student', path: 'renewals' },
    samples: { name: 'Kamlesh Singh', awardNo: 'AWD-2026-QZPZYG', reason: 'Renewal not completed' },
  },
  {
    key: 'payment_receipt',
    name: 'aci_payment_received',
    header: { text: 'Payment received' },
    body: 'Dear {{1}},\n\nWe have received your payment. Thank you.\n\n*Amount:* ₹{{2}}\n*Towards:* {{3}}\n*Reference:* {{4}}\n\nYou can view all your payments in your athlete portal.',
    params: ['name', 'amount', 'purposeLabel', 'orderNo'],
    button: { text: 'View payments', portal: 'student', path: 'payments' },
    samples: { name: 'Kamlesh Singh', amount: '28,320.00', purposeLabel: 'Scholarship admin fee', orderNo: 'PAY-2026-CYCHXJ' },
  },
  {
    key: 'payment_failed',
    name: 'aci_payment_failed',
    header: { text: 'Payment not completed' },
    body: 'Dear {{1}},\n\nYour payment towards the {{2}} could not be completed.\n\nYou can try again from your athlete portal.',
    params: ['name', 'purpose'],
    button: { text: 'Try again', portal: 'student', path: 'applications' },
    samples: { name: 'Kamlesh Singh', purpose: 'scholarship admin fee' },
  },
  {
    key: 'tax_invoice',
    name: 'aci_tax_invoice',
    header: { document: true },
    body: 'Dear {{1}},\n\nThank you for your payment. Please find attached GST tax invoice *{{2}}* dated {{3}}.\n\n*Scholarship:* {{4}}\n*Taxable value:* ₹{{5}}\n*GST:* ₹{{6}}\n*Invoice total:* ₹{{7}}\n\nPlease keep this invoice for your records.',
    params: ['name', 'invoiceNo', 'invoiceDate', 'awardNo', 'taxable', 'tax', 'total'],
    samples: {
      name: 'Kamlesh Singh',
      invoiceNo: 'ACI/26-27/00001',
      invoiceDate: '28 Nov 2026',
      awardNo: 'AWD-2026-QZPZYG',
      taxable: '24,000.00',
      tax: '4,320.00',
      total: '28,320.00',
    },
  },
  {
    key: 'membership_invoice',
    name: 'aci_membership_invoice',
    header: { document: true },
    body: 'Dear {{1}},\n\nThank you for your payment. Please find attached GST tax invoice *{{2}}* dated {{3}}.\n\n*Membership:* {{4}}\n*Taxable value:* ₹{{5}}\n*GST:* ₹{{6}}\n*Invoice total:* ₹{{7}}\n\nPlease keep this invoice for your records.',
    params: ['name', 'invoiceNo', 'invoiceDate', 'membershipNo', 'taxable', 'tax', 'total'],
    samples: {
      name: 'Kamlesh Singh',
      invoiceNo: 'ACI/26-27/00002',
      invoiceDate: '3 Dec 2026',
      membershipNo: 'MEM-2026-000001',
      taxable: '843.22',
      tax: '151.78',
      total: '995.00',
    },
  },
  {
    key: 'agreement_signed',
    name: 'aci_agreement_signed',
    header: { document: true },
    body: 'Dear {{1}},\n\nYour *{{2}}* was signed on {{3}}. The signed copy is attached for your records.\n\nThank you.',
    params: ['name', 'agreementName', 'signedOn'],
    samples: { name: 'Kamlesh Singh', agreementName: 'Athlete Representation Agreement', signedOn: '28 Nov 2026' },
  },
  {
    key: 'staff_invite',
    name: 'aci_staff_access',
    header: { text: 'Staff portal access' },
    body: 'Hello,\n\nYou have been given access to the *Alumni Connect India* staff portal with the role *{{1}}*.\n\nSign in with this mobile number to get started.',
    params: ['role'],
    button: { text: 'Open staff portal', portal: 'admin', path: 'login' },
    samples: { role: 'Reviewer' },
  },
  {
    key: 'university_new_application',
    name: 'aci_university_new_application',
    header: { text: 'Application to review' },
    body: 'Dear {{1}},\n\nApplication *{{2}}* has been sent to *{{3}}* and is waiting for your decision.\n\nSign in to see the athlete and the documents.',
    params: ['name', 'reference', 'universityName'],
    button: { text: 'Review application', portal: 'admin', path: 'applications' },
    samples: { name: 'Registrar', reference: 'APP-2026-J3G4V8', universityName: 'IES University, Bhopal' },
  },
  {
    key: 'referral_code',
    name: 'aci_staff_referral_code',
    header: { text: 'Your referral code' },
    body:
      'Dear {{1}},\n\nYour *Alumni Connect India* referral code is *{{2}}*.\n\n' +
      'Share the code, or your sign-up link below, with athletes. Every athlete who signs up with it is credited to you.\n\n' +
      'Your sign-up link: {{3}}\n\nThank you for helping athletes find their scholarship.',
    params: ['name', 'code', 'signupLink'],
    button: { text: 'Open my sign-up link', portal: 'student', path: 'login?signup=1&ref={{code}}' },
    samples: { name: 'Rahul Sharma', code: 'RAHUL245', signupLink: '{{studentWebUrl}}/login?signup=1&ref=RAHUL245' },
  },
];

export const WA_BY_KEY = new Map(WA_TEMPLATES.map((t) => [t.key, t]));

/**
 * Promotional templates (Meta "Marketing" category) for broadcasts and automations: bringing people to sign up,
 * finish their profile and apply. Variables are filled per person (first name, open scholarships that fit them, steps
 * left). The button opens the athlete app at a page chosen when sending (with tracking tags). Every one carries a
 * "Stop promotions" button, which opts the person out of all broadcasts.
 */
export const WA_MARKETING_TEMPLATES: WaTemplateDef[] = [
  {
    key: 'mkt_signup_invite',
    name: 'aci_signup_invite',
    category: 'MARKETING',
    header: { text: 'Sports scholarships for athletes' },
    body:
      'Hi {{1}},\n\n*{{2}} sports scholarships* at our partner universities are open for athletes right now.\n\n' +
      'Create your free athlete profile in a few minutes and apply from your phone before the seats fill up.',
    params: ['name', 'scholarshipCount'],
    button: { text: 'Create my profile', portal: 'student', path: 'login?signup=1' },
    quickReply: 'Stop promotions',
    samples: { name: 'Aarav', scholarshipCount: '24' },
  },
  {
    key: 'mkt_finish_profile',
    name: 'aci_finish_profile',
    category: 'MARKETING',
    header: { text: 'Scholarships are waiting for you' },
    body:
      'Hi {{1}},\n\n*{{2}} scholarships* are open right now, and your athlete profile is just *{{3}} step(s)* away from complete.\n\n' +
      'Finish it today so you can apply before the seats are taken.',
    params: ['name', 'scholarshipCount', 'stepsLeft'],
    button: { text: 'Complete my profile', portal: 'student', path: 'onboarding' },
    quickReply: 'Stop promotions',
    samples: { name: 'Aarav', scholarshipCount: '24', stepsLeft: '2' },
  },
  {
    key: 'mkt_submit_profile',
    name: 'aci_submit_profile',
    category: 'MARKETING',
    header: { text: 'One tap left: submit your profile' },
    body:
      'Hi {{1}},\n\nYour athlete profile is complete but not submitted yet. Submit it for review so you can apply for *{{2}} open scholarships*.\n\n' +
      'It takes less than a minute.',
    params: ['name', 'scholarshipCount'],
    button: { text: 'Submit my profile', portal: 'student', path: 'profile' },
    quickReply: 'Stop promotions',
    samples: { name: 'Aarav', scholarshipCount: '24' },
  },
  {
    key: 'mkt_eligible_scholarships',
    name: 'aci_eligible_scholarships',
    category: 'MARKETING',
    header: { text: 'You can apply for scholarships' },
    body:
      'Hi {{1}},\n\nGood news! Based on your sport and profile you are eligible for *{{2}} open scholarships*, including *{{3}}*.\n\n' +
      'Apply from your phone before the seats are filled.',
    params: ['name', 'scholarshipCount', 'topScholarship'],
    button: { text: 'See my scholarships', portal: 'student', path: 'programs' },
    quickReply: 'Stop promotions',
    samples: { name: 'Aarav', scholarshipCount: '6', topScholarship: 'Athletics Excellence Scholarship (LPU)' },
  },
  {
    // Short sign-up invite for the imported contacts list. No name variable on purpose: some imported names are not fit to
    // show, so everyone is greeted as "Athlete".
    key: 'mkt_sports_scholarship_invite',
    name: 'aci_sports_scholarship_invite',
    category: 'MARKETING',
    header: { text: 'Sports scholarships for higher studies' },
    body:
      'Hi Athlete,\n\nPlay a sport? You could study at a top university on a sports scholarship.\n\n' +
      'Register free on *Alumni Connect India* and apply from your phone.',
    params: [],
    button: { text: 'Register now', portal: 'student', path: 'login?signup=1' },
    quickReply: 'Stop promotions',
    samples: {},
  },
  {
    key: 'mkt_profile_changes',
    name: 'aci_profile_changes_reminder',
    category: 'UTILITY',
    header: { text: 'Your profile needs a few changes' },
    body:
      'Dear {{1}},\n\nOur team asked for a few changes to your athlete profile and it is still waiting for them.\n\n' +
      'Please update it so we can finish your review and you can start applying.',
    params: ['name'],
    button: { text: 'Update my profile', portal: 'student', path: 'profile' },
    samples: { name: 'Aarav' },
  },
  {
    // Short check-in for athletes who signed up but have not finished their profile: a question about their own
    // profile, so it reads as help rather than an offer. Submitted as Utility, but Meta approved it as Marketing
    // (2026-12-09), so it is one. Replies land in the WhatsApp inbox.
    key: 'mkt_profile_incomplete',
    name: 'aci_profile_incomplete',
    category: 'MARKETING',
    body:
      'Hi {{1}}, your athlete profile stopped at *{{2}} of 4 steps left*.\n\n' +
      'Did something go wrong? Reply here and we will help, or continue below.',
    params: ['name', 'stepsLeft'],
    button: { text: 'Complete my profile', portal: 'student', path: 'onboarding' },
    samples: { name: 'Aarav', stepsLeft: '2' },
  },
  {
    // Membership benefits for signed-up athletes who are not members. Asked for as Utility, but inviting someone to buy
    // a paid plan is Marketing under Meta's rules (and Meta reclassed even the plain profile check-in), so it is
    // submitted as Marketing with the opt-out button. No price in the text: it lives on the membership page, so a
    // price change never needs a new template. Curiosity comes from a true fact about how universities see the list,
    // with no urgency, no "free"/"guaranteed" and no money promises, so it does not read as spam.
    key: 'mkt_membership_benefits',
    name: 'aci_membership_benefits',
    category: 'MARKETING',
    header: { text: 'Who do universities see first?' },
    body:
      'Hi {{1}},\n\nWhen a partner university opens its list of athlete applications, *ACI members are at the top*.\n\n' +
      'Members can also apply to every partner university and get ACI Coins and an FGSN Learn coupon.\n\n' +
      'See what membership includes for you.',
    params: ['name'],
    button: { text: "See what's included", portal: 'student', path: 'membership' },
    quickReply: 'Stop promotions',
    samples: { name: 'Aarav' },
  },
];

/**
 * Login code (Meta "Authentication" category). Meta writes the body itself ("<code> is your verification code. For
 * your security, do not share this code."); we choose the expiry line and the copy-code button. Keep
 * `expiryMinutes` equal to the auth service's AUTH_OTP_TTL_SECONDS / 60. Switch to it with META_WA_OTP_TEMPLATE
 * only once Meta has approved it.
 */
export const WA_OTP_TEMPLATE = { name: 'aci_login_code', expiryMinutes: 5, buttonText: 'Copy code' };

/** The URL button's dynamic suffix with any `{{var}}` filled (URL-encoded) from `vars`. */
export function waButtonSuffix(t: WaTemplateDef, vars: Record<string, unknown>): string {
  return (t.button?.path ?? '').replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k: string) => encodeURIComponent(String(vars[k] ?? '')));
}

/** Meta rejects parameters with new lines, tabs, more than 4 spaces in a row, or empty text. */
export { waParam } from './campaign-templates';
