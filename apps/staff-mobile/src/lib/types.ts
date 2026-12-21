import type { Role } from '@aci/contracts';

export interface SessionUser {
  id: string;
  phone: string;
  email: string | null;
  /** False: an admin added this email and the person has not confirmed it */
  emailConfirmed?: boolean;
  fullName: string | null;
  role: Role;
  roles: Role[];
  status: string;
  /** University logins: which university, and what they may do there (UNIVERSITY_DUTIES) */
  universityId?: string | null;
  universityAccess?: string[];
}

export interface OtpChallenge {
  challengeId: string;
  channel: Channel;
  maskedPhone?: string;
  maskedEmail?: string;
  resendAfterSeconds: number;
  /** Local servers only */
  devCode?: string;
}
export type Channel = 'WHATSAPP' | 'SMS' | 'EMAIL';

export interface Phone {
  id: string;
  name: string;
  platform: string;
  osVersion: string | null;
  appVersion: string;
  idChecks: 'NONE' | 'ASKED' | 'APPROVED';
  lastSeenAt: string;
  current: boolean;
}

export interface StaffPhone extends Phone {
  user: { id: string; fullName: string | null; roles: Role[] };
  mayCheckIds: boolean;
}

export interface Registration {
  phone: Phone;
  mayCheckIds: boolean;
  refreshNeeded: boolean;
  updateRequired: boolean;
}

export interface Page<T> {
  items: T[];
  total: number;
}
