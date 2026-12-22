import type { NotificationChannel } from '@aci/contracts';

export interface DefaultTemplate {
  key: string;
  channel: NotificationChannel;
  subject?: string;
  body: string;
}

/**
 * Seeded on startup when missing; admins can then edit them in Settings → Notifications.
 * Variables available everywhere: {{brand}}, {{studentPortalUrl}}, {{publicSiteUrl}}.
 */
export const DEFAULT_TEMPLATES: DefaultTemplate[] = [
  // Internal: sent to the support inbox when an athlete taps "Request account deletion" in the app.
  {
    key: 'account_deletion_requested',
    channel: 'EMAIL',
    subject: 'Account deletion request: {{phone}}',
    body: 'An account deletion request was made in the app.\n\nName: {{name}}\nMobile: {{phone}}\nEmail: {{email}}\nRole: {{role}}\nUser ID: {{userId}}\nRequested at: {{requestedAt}}\nReason: {{reason}}\n\nPlease confirm with the account holder on their registered number and complete the deletion within 30 days, as promised on {{publicSiteUrl}}/delete-account (keep records the law requires).\n\n— {{brand}}',
  },
  { key: 'welcome', channel: 'WHATSAPP', body: 'Welcome to {{brand}}! Complete your athlete profile to start applying for scholarships: {{studentPortalUrl}}/onboarding' },

  { key: 'profile_submitted', channel: 'WHATSAPP', body: 'Hi {{name}}, your athlete profile ({{athleteCode}}) has been submitted. Our team will verify your documents shortly.' },
  { key: 'profile_submitted', channel: 'EMAIL', subject: 'Your {{brand}} athlete profile was submitted', body: 'Hi {{name}},\n\nYour athlete profile ({{athleteCode}}) has been submitted and is now under verification.\n\nYou can browse and apply for scholarships here: {{studentPortalUrl}}/programs\n\n— {{brand}}' },
  { key: 'profile_reviewed', channel: 'WHATSAPP', body: 'Hi {{name}}, your athlete profile review is complete: {{status}}. {{remarks}} Details: {{studentPortalUrl}}/profile' },

  // Applications to a university without a listed scholarship ("Apply" on a university)
  { key: 'university_request_staff', channel: 'EMAIL', subject: 'New application: {{athleteName}} to {{universityName}}', body: 'An athlete has applied to a university.\n\nAthlete: {{athleteName}} ({{athleteCode}})\nSport: {{sport}}\nUniversity: {{universityName}}\n\nOpen it in the staff portal: {{adminPortalUrl}}/university-requests\n\n— {{brand}}' },
  { key: 'university_request_received', channel: 'WHATSAPP', body: 'Hi {{name}}, we have received your application to {{universityName}}. Our team will check it and message you. Track it: {{studentPortalUrl}}/applications' },
  { key: 'university_request_documents', channel: 'WHATSAPP', body: 'Hi {{name}}, we have your application to {{universityName}}. To process it, we still need: {{missing}}. Please add this here: {{studentPortalUrl}}/onboarding' },
  { key: 'university_request_sent', channel: 'WHATSAPP', body: 'Hi {{name}}, our team has checked your profile and sent your application to {{universityName}}. We will message you when they reply. Track it: {{studentPortalUrl}}/applications' },
  { key: 'university_request_interested', channel: 'WHATSAPP', body: 'Good news {{name}}! {{universityName}} is interested in your application. {{nextStep}} Open: {{studentPortalUrl}}/onboarding' },
  { key: 'university_request_not_selected', channel: 'WHATSAPP', body: 'Hi {{name}}, your application to {{universityName}} was not selected this time. You can apply to other universities: {{studentPortalUrl}}/programs' },

  { key: 'application_confirm', channel: 'WHATSAPP', body: 'Hi {{name}}, your scholarship application to {{universityName}} ({{programName}}) is ready. Before we send it, please choose your course and accept the admin fee terms: {{studentPortalUrl}}/applications/{{applicationId}}' },
  { key: 'application_submitted', channel: 'WHATSAPP', body: 'Your scholarship application {{applicationNo}} has been received. We will update you as it is reviewed. Track it: {{studentPortalUrl}}/applications' },
  { key: 'application_forwarded', channel: 'WHATSAPP', body: 'Good news! Your application {{applicationNo}} has been shortlisted and forwarded to the university for final approval.' },
  { key: 'application_rejected', channel: 'WHATSAPP', body: 'Update on application {{applicationNo}}: it was not approved this time. {{note}} You can apply to other open programs: {{studentPortalUrl}}/programs' },
  { key: 'application_expired', channel: 'WHATSAPP', body: 'Your application {{applicationNo}} has expired because the agreements were not signed in time. Contact us if this is a mistake.' },

  { key: 'agreements_ready', channel: 'WHATSAPP', body: 'Congratulations {{name}}! 🎉 You have been awarded a scholarship at {{universityName}}. To accept it, sign your Scholarship Award Agreement and Representation Agreement within {{deadlineDays}} days: {{studentPortalUrl}}/agreements' },
  { key: 'agreements_ready', channel: 'EMAIL', subject: 'Action required: sign your scholarship agreements', body: 'Congratulations {{name}}!\n\nYou have been awarded a {{durationYears}}-year scholarship at {{universityName}} ({{programName}}).\n\nPlease sign both the Scholarship Award Agreement and the Representation Agreement within {{deadlineDays}} days: {{studentPortalUrl}}/agreements\n\n— {{brand}}' },
  { key: 'agreement_reminder', channel: 'WHATSAPP', body: 'Reminder: your {{agreementName}} is waiting for your signature. Sign here: {{studentPortalUrl}}/agreements' },
  { key: 'agency_fee_due', channel: 'WHATSAPP', body: 'Your scholarship {{awardNo}} at {{universityName}} is approved. Pay the admin fee of {{amount}} to activate it: {{studentPortalUrl}}/applications' },
  { key: 'award_activated', channel: 'WHATSAPP', body: 'Your scholarship {{awardNo}} at {{universityName}} is now ACTIVE. Remember: you must renew and re-sign every year to keep receiving it.' },

  { key: 'renewal_reminder', channel: 'WHATSAPP', body: 'Hi {{name}}, your Year {{yearNumber}} scholarship renewal is due on {{dueDate}}. No signature, no scholarship that year — renew here: {{studentPortalUrl}}/renewals' },
  { key: 'renewal_reminder', channel: 'EMAIL', subject: 'Your Year {{yearNumber}} scholarship renewal is due {{dueDate}}', body: 'Hi {{name}},\n\nYour scholarship must be renewed every year. Your Year {{yearNumber}} renewal is due on {{dueDate}}.\n\nRenew and sign here: {{studentPortalUrl}}/renewals\n\n— {{brand}}' },
  { key: 'renewal_open', channel: 'WHATSAPP', body: 'Your Year {{yearNumber}} renewal forms are ready. Please register and sign by {{deadline}}: {{studentPortalUrl}}/renewals' },
  { key: 'renewal_done', channel: 'WHATSAPP', body: 'Done! Your scholarship has been renewed for Year {{yearNumber}} ({{academicYear}}).' },
  { key: 'award_suspended', channel: 'WHATSAPP', body: 'Your scholarship {{awardNo}} has been SUSPENDED: {{reason}}. Please contact us or complete your renewal: {{studentPortalUrl}}/renewals' },
  { key: 'award_suspended', channel: 'EMAIL', subject: 'Your scholarship has been suspended', body: 'Your scholarship {{awardNo}} has been suspended.\n\nReason: {{reason}}\n\nComplete your renewal or contact us: {{studentPortalUrl}}/renewals\n\n— {{brand}}' },

  { key: 'payment_receipt', channel: 'WHATSAPP', body: 'Payment received: ₹{{amount}} for {{purpose}} (receipt {{orderNo}}). Thank you!' },
  { key: 'payment_receipt', channel: 'EMAIL', subject: 'Payment received: ₹{{amount}} ({{orderNo}})', body: 'Dear {{name}},\n\nWe have received your payment of ₹{{amount}} for the {{purpose}} (reference {{orderNo}}). Thank you.\n\nYou can see all your payments at {{studentPortalUrl}}/payments\n\n{{brand}}' },
  { key: 'tax_invoice', channel: 'EMAIL', subject: 'Tax invoice {{invoiceNo}} for your scholarship admin fee', body: 'Dear {{name}},\n\nThank you for your payment. Please find attached GST tax invoice {{invoiceNo}} for the admin fee on scholarship {{awardNo}} at {{universityName}}.\n\nTaxable value: ₹{{taxable}}\nGST: ₹{{tax}}\nInvoice total: ₹{{total}}\n\nYou can also download it any time from {{studentPortalUrl}}/documents\n\n{{companyName}}' },
  { key: 'tax_invoice', channel: 'WHATSAPP', body: 'Tax invoice {{invoiceNo}} for ₹{{total}} (admin fee for scholarship {{awardNo}}) has been issued and emailed to you. Download it from {{studentPortalUrl}}/documents' },
  { key: 'membership_invoice', channel: 'EMAIL', subject: 'Tax invoice {{invoiceNo}} for your athlete membership', body: 'Dear {{name}},\n\nThank you for your payment. Please find attached GST tax invoice {{invoiceNo}} for athlete membership {{membershipNo}}.\n\nTaxable value: ₹{{taxable}}\nGST: ₹{{tax}}\nInvoice total: ₹{{total}}\n\nYou can also download it any time from {{studentPortalUrl}}/membership\n\n{{companyName}}' },
  { key: 'membership_invoice', channel: 'WHATSAPP', body: 'Tax invoice {{invoiceNo}} for ₹{{total}} (athlete membership {{membershipNo}}) has been issued and emailed to you. Download it from {{studentPortalUrl}}/membership' },
  { key: 'agreement_signed', channel: 'WHATSAPP', body: 'Your {{agreementName}} was signed on {{signedOn}}. A signed copy has been emailed to you and is in your athlete portal under Agreements' },
  { key: 'agreement_signed', channel: 'EMAIL', subject: 'Signed copy: {{agreementName}}', body: 'Dear {{name}},\n\nYour {{agreementName}} was signed on {{signedOn}}. The signed copy is attached for your records.\n\nYou can also download it any time from {{studentPortalUrl}}/agreements\n\n{{brand}}' },
  { key: 'payment_failed', channel: 'WHATSAPP', body: 'Your payment for {{purpose}} did not go through. You can retry from {{studentPortalUrl}}/applications' },

  // Staff: an employee's referral code, sent from Marketing → Referral codes
  { key: 'referral_code', channel: 'WHATSAPP', body: 'Hi {{name}}, your {{brand}} referral code is {{code}}. Share it, or your sign-up link, with athletes: {{signupLink}}' },
  { key: 'referral_code', channel: 'EMAIL', subject: 'Your {{brand}} referral code: {{code}}', body: 'Dear {{name}},\n\nYour {{brand}} referral code is {{code}}.\n\nShare the code, or one of your links, with athletes. Every athlete who signs up with it is credited to you.\n\nSign-up link: {{signupLink}}\nWebsite link: {{websiteLink}}{{dashboardLine}}\n\n{{brand}}' },

  // The people at a university who sign in to its portal. Never an athlete's name: only a number to look up after signing in.
  { key: 'university_new_application', channel: 'WHATSAPP', body: 'Hello {{name}}, application {{reference}} is waiting for the decision of {{universityName}}. Sign in to review it: {{adminPortalUrl}}/applications' },
  { key: 'university_new_application', channel: 'EMAIL', subject: 'An athlete is waiting for your decision ({{reference}})', body: 'Dear {{name}},\n\nWe have checked an athlete and sent the application to {{universityName}} for your decision.\n\nApplication: {{reference}}\n\nSign in to see the profile and documents, and to approve or reject: {{adminPortalUrl}}/applications\n\n— {{brand}}' },
  { key: 'university_approval_returned', channel: 'EMAIL', subject: 'Please check your approval again ({{reference}})', body: 'Dear {{name}},\n\nWe could not confirm your approval of application {{reference}} yet. The reason is shown on the application.\n\nOpen it, correct it and approve it again: {{adminPortalUrl}}/applications\n\n— {{brand}}' },
  { key: 'university_new_request', channel: 'EMAIL', subject: 'An athlete would like to join {{universityName}}', body: 'Dear {{name}},\n\nAn athlete ({{reference}}) has asked for {{universityName}}, and we have checked their profile.\n\nSee the summary and tell us if you are interested: {{adminPortalUrl}}/athlete-requests\n\n— {{brand}}' },
  { key: 'university_item_approved', channel: 'EMAIL', subject: 'Approved: {{reference}}', body: 'Dear {{name}},\n\nYour changes to {{reference}} are approved and now on the public website.\n\nOpen the portal: {{adminPortalUrl}}\n\n— {{brand}}' },
  { key: 'university_item_returned', channel: 'EMAIL', subject: 'Please change: {{reference}}', body: 'Dear {{name}},\n\nWe looked at your changes to {{reference}} and need something corrected first. What to change is shown in the portal.\n\nOpen the portal: {{adminPortalUrl}}\n\n— {{brand}}' },

  { key: 'staff_invite', channel: 'WHATSAPP', body: 'You have been added to the {{brand}} admin portal as {{role}}. Log in with this number: {{adminPortalUrl}}' },
];

/**
 * Defaults that changed after release. Seeding never overwrites a template, so a stored body still equal to the old
 * default (never edited in Settings) is moved to the new one on startup; edited templates are left alone.
 */
export const TEMPLATE_UPGRADES: { key: string; channel: NotificationChannel; from: string; to: string }[] = [
  // The plain-text version now carries the employee dashboard link too ({{dashboardLine}} is empty without a login).
  {
    key: 'referral_code',
    channel: 'EMAIL',
    from: 'Dear {{name}},\n\nYour {{brand}} referral code is {{code}}.\n\nShare the code, or one of your links, with athletes. Every athlete who signs up with it is credited to you.\n\nSign-up link: {{signupLink}}\nWebsite link: {{websiteLink}}\n\n{{brand}}',
    to: 'Dear {{name}},\n\nYour {{brand}} referral code is {{code}}.\n\nShare the code, or one of your links, with athletes. Every athlete who signs up with it is credited to you.\n\nSign-up link: {{signupLink}}\nWebsite link: {{websiteLink}}{{dashboardLine}}\n\n{{brand}}',
  },
];

export function render(template: string, vars: Record<string, string | number | undefined>): string {
  return template.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k) => {
    const v = vars[k];
    return v === undefined || v === null ? '' : String(v);
  });
}
