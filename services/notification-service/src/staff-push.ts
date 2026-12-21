import type { StaffPushKind } from '@aci/contracts';

/**
 * Wording of push messages to staff phones. They show on locked screens, so never a name, number or ID detail.
 * `path` is the screen the app opens.
 */
export const STAFF_PUSH: Record<StaffPushKind, { title: string; body: string; path: string }> = {
  TEST: { title: 'Notifications work', body: 'This phone gets messages from the staff app.', path: '/' },
  PHONE_APPROVAL_ASKED: { title: 'Phone waiting for approval', body: 'A colleague asks to check IDs on their phone.', path: '/phones' },
  PHONE_APPROVED: { title: 'Phone approved', body: 'You can now check IDs on this phone.', path: '/' },
  CHAT_WAITING: { title: 'A chat needs an answer', body: 'Somebody asked for the team on WhatsApp.', path: '/chats' },
  CHAT_GIVEN: { title: 'New chat for you', body: 'A WhatsApp chat was given to you.', path: '/chats' },
  CHAT_REPLY: { title: 'New message in your chat', body: 'Somebody you are helping wrote again.', path: '/chats' },
  CHAT_CLOSING: { title: 'Less than 2 hours to reply', body: 'After that, only a message template can be sent.', path: '/chats' },
  CHECK_WAITING: { title: 'Profile to check', body: 'An athlete sent a profile for checking.', path: '/checks' },
  APPROVAL_WAITING: { title: 'Approval waiting', body: 'A colleague needs a second person.', path: '/approvals' },
  APPROVED: { title: 'Approved', body: 'Something you prepared was approved.', path: '/' },
  RETURNED: { title: 'Sent back to you', body: 'Something you prepared needs a change.', path: '/' },
};

export interface PushTicket {
  status: 'ok' | 'error';
  message?: string;
  details?: { error?: string };
}

/** Addresses Expo says no longer exist (app removed). Tickets come back in the order the messages were sent. */
export const goneTokens = (tokens: string[], tickets: PushTicket[]) => tokens.filter((_, i) => tickets[i]?.details?.error === 'DeviceNotRegistered');
