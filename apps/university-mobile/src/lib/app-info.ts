import { UNIVERSITY_DUTY_TEXT, type UniversityDuty } from '@aci/contracts';
import type { SessionUser } from '@/lib/types';

/** What this app is called and who it is for. Same names as in the staff app's file, which this one replaces. */
export const APP = {
  name: 'University app',
  signInTitle: 'University sign-in',
  signInText: 'For universities that work with Alumni Connect India. We send you a 6-digit code.',
  account: 'a university login',
  wrongAccount: 'This app is for universities that work with Alumni Connect India. This number has no university login.',
  signedOut: 'You were signed out. Sign in again, or ask the head of your university’s logins.',
  openPrompt: 'Open the university app',
  pushChannel: 'Messages',
  rolesLabel: 'You may do',
  signOutPhoneText: 'It needs a new code to sign in.',
  oneUniversity: true,
};

export const dutyNames = (d: readonly string[] | undefined) => (d?.length ? d.map((x) => UNIVERSITY_DUTY_TEXT[x as UniversityDuty]?.label ?? x) : ['View only']);
export const roleText = (u: SessionUser | null) => dutyNames(u?.universityAccess);
