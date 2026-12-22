import type { Permission, StaffPushKind, UniversityAlertKind } from '@aci/contracts';

/**
 * Wording of push messages to the phones of staff and universities. They show on locked screens, so never a name, number or ID detail.
 * `path` is the screen the app opens.
 */
export const STAFF_PUSH: Record<StaffPushKind, { title: string; body: string; path: string }> = {
  TEST: { title: 'Notifications work', body: 'This phone gets messages from Alumni Connect India.', path: '/' },
  PHONE_APPROVAL_ASKED: { title: 'Phone waiting for approval', body: 'A colleague asks to check IDs on their phone.', path: '/phones' },
  PHONE_APPROVED: { title: 'Phone approved', body: 'You can now check IDs on this phone.', path: '/' },
  CHAT_WAITING: { title: 'A chat needs an answer', body: 'Somebody asked for the team on WhatsApp.', path: '/chats' },
  CHAT_GIVEN: { title: 'New chat for you', body: 'A WhatsApp chat was given to you.', path: '/chats' },
  CHAT_REPLY: { title: 'New message in your chat', body: 'Somebody you are helping wrote again.', path: '/chats' },
  CHAT_CLOSING: { title: 'Less than 2 hours to reply', body: 'After that, only a message template can be sent.', path: '/chats' },
  CHAT_LATE: { title: 'A chat waits over 1 hour', body: 'Somebody still has no answer on WhatsApp.', path: '/chats' },
  REMINDER: { title: 'Reminder', body: 'A follow-up you set is due now.', path: '/reminders' },
  CHECK_WAITING: { title: 'Profile to check', body: 'An athlete sent a profile for checking.', path: '/checks' },
  APPLICATION_NEW: { title: 'New application', body: 'An athlete applied for a scholarship.', path: '/applications' },
  APPLICATION_CONFIRMED: { title: 'Athlete confirmed', body: 'Course chosen and fee terms accepted. You can go on.', path: '/applications' },
  REQUEST_NEW: { title: 'New university request', body: 'An athlete applied to a university.', path: '/requests' },
  REQUEST_INTERESTED: { title: 'A university is interested', body: 'Create the application for the athlete.', path: '/requests?tab=INTERESTED' },
  REQUEST_NOT_SELECTED: { title: 'A university answered', body: 'An athlete was not selected.', path: '/requests?tab=NOT_SELECTED' },
  RENEWAL_OVERDUE: { title: 'Renewal overdue', body: 'A scholarship was not renewed in time.', path: '/renewals' },
  APPROVAL_WAITING: { title: 'Approval waiting', body: 'A colleague needs a second person.', path: '/approvals' },
  UNIVERSITY_APPROVED: { title: 'Approval to confirm', body: 'The approval of a university needs a second person.', path: '/applications?tab=CONFIRM' },
  AWARD_DISPUTED: { title: 'A university reports a problem', body: 'Something is wrong with a signed scholarship.', path: '/students?tab=DISPUTED' },
  APPROVED: { title: 'Approved', body: 'Something you prepared was approved.', path: '/' },
  RETURNED: { title: 'Sent back to you', body: 'Something you prepared needs a change.', path: '/' },
  UNIVERSITY_APPLICATION: { title: 'New application', body: 'An athlete waits for your decision.', path: '/applications' },
  UNIVERSITY_APPROVAL_RETURNED: { title: 'Approval sent back', body: 'Please look at an application again.', path: '/applications' },
  UNIVERSITY_REQUEST: { title: 'New athlete request', body: 'An athlete would like to join your university.', path: '/requests' },
  UNIVERSITY_AWARD: { title: 'Scholarship signed', body: 'An athlete signed. Please confirm the scholarship.', path: '/students' },
  UNIVERSITY_ITEM_APPROVED: { title: 'Now on the website', body: 'Something you prepared was approved.', path: '/' },
  UNIVERSITY_ITEM_RETURNED: { title: 'Sent back to you', body: 'Something you prepared needs a change.', path: '/' },
};

/** The push for each message to a university. `may`: only to those whose work it is; the others see it when they look. */
export const UNIVERSITY_PUSH: Record<UniversityAlertKind, { kind: StaffPushKind; may: Permission }> = {
  APPLICATION_NEW: { kind: 'UNIVERSITY_APPLICATION', may: 'awards.record' },
  APPROVAL_RETURNED: { kind: 'UNIVERSITY_APPROVAL_RETURNED', may: 'awards.record' },
  REQUEST_NEW: { kind: 'UNIVERSITY_REQUEST', may: 'requests.answer' },
  SCHOLARSHIP_APPROVED: { kind: 'UNIVERSITY_ITEM_APPROVED', may: 'catalogue.propose' },
  SCHOLARSHIP_RETURNED: { kind: 'UNIVERSITY_ITEM_RETURNED', may: 'catalogue.propose' },
  PAGE_APPROVED: { kind: 'UNIVERSITY_ITEM_APPROVED', may: 'universities.profile' },
  PAGE_RETURNED: { kind: 'UNIVERSITY_ITEM_RETURNED', may: 'universities.profile' },
};

export interface PushTicket {
  status: 'ok' | 'error';
  message?: string;
  details?: { error?: string };
}

/** Addresses Expo says no longer exist (app removed). Tickets come back in the order the messages were sent. */
export const goneTokens = (tokens: string[], tickets: PushTicket[]) => tokens.filter((_, i) => tickets[i]?.details?.error === 'DeviceNotRegistered');
