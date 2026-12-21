import { rolesOf } from '@aci/contracts';
import { statusLabel } from './format';
import type { SessionUser } from './types';

/** What this app is called and who it is for. The university app has its own (apps/university-mobile/src/lib/app-info.ts). */
export const APP = {
  name: 'Staff app',
  signInTitle: 'Staff sign-in',
  signInText: 'For the Alumni Connect India team. We send you a 6-digit code.',
  account: 'a staff account',
  wrongAccount: 'This app is for the Alumni Connect India team. Universities have their own app; referral accounts please use the web portal.',
  signedOut: 'You were signed out. Sign in again, or ask an admin.',
  openPrompt: 'Open the staff app',
  pushChannel: 'Staff messages',
  rolesLabel: 'Roles',
  signOutPhoneText: 'It needs a new code to sign in, and a new approval for ID checks.',
  /** Everybody in this app belongs to one university, so its name is not repeated on every row */
  oneUniversity: false,
};
export const roleText = (u: SessionUser | null) => rolesOf(u).map(statusLabel);
