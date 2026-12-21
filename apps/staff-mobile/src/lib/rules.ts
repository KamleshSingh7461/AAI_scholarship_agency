import { can, STAFF_ROLES, rolesOf, type Permission, type Role } from '@aci/contracts';

type Person = { role: Role; roles: Role[] } | null | undefined;

/** University logins and referral employees use the web portal. */
export const mayUseApp = (u: Person) => rolesOf(u).some((r) => STAFF_ROLES.includes(r));

const LOCK_AFTER_MS = 2 * 60_000;
/** Lock after 2 minutes away. A clock that was set back also locks. */
export const shouldLock = (leftAt: number, now: number) => now < leftAt || now - leftAt >= LOCK_AFTER_MS;

export interface Area {
  key: string;
  title: string;
  sub: string;
  icon: 'checkmark-done-outline' | 'chatbubbles-outline' | 'id-card-outline' | 'school-outline' | 'phone-portrait-outline' | 'people-outline';
  /** Any one of these */
  needs: Permission[];
  path: '/phones' | '/staff' | '/chats' | '/checks' | '/catalogue' | '/approvals';
}

const AREAS: Area[] = [
  { key: 'chats', title: 'WhatsApp chats', sub: 'Read and answer messages', icon: 'chatbubbles-outline', needs: ['inbox.use'], path: '/chats' },
  { key: 'ids', title: 'ID checks', sub: 'Check documents and profiles', icon: 'id-card-outline', needs: ['athletes.verify'], path: '/checks' },
  { key: 'catalogue', title: 'Universities and scholarships', sub: 'Prepare drafts and send them for approval', icon: 'school-outline', needs: ['catalogue.edit'], path: '/catalogue' },
  { key: 'approvals', title: 'Approvals', sub: 'Universities, scholarships and refunds that need a second person', icon: 'checkmark-done-outline', needs: ['catalogue.publish', 'payments.refund'], path: '/approvals' },
  { key: 'phones', title: 'Staff phones', sub: 'Approve phones for ID checks, sign a phone out', icon: 'phone-portrait-outline', needs: ['staff.manage'], path: '/phones' },
  { key: 'staff', title: 'Block a person', sub: 'For a lost phone or somebody who left', icon: 'people-outline', needs: ['staff.manage'], path: '/staff' },
];
/** What this person's roles give them. The server checks every action again. */
export const areasFor = (u: Person) => AREAS.filter((a) => can(u, ...a.needs));

/** Screens a push message may open. */
const PUSH_PATHS = ['/phones', '/chats', '/checks', '/approvals'] as const;
export const pushPath = (p: unknown): '/' | (typeof PUSH_PATHS)[number] => PUSH_PATHS.find((x) => x === p) ?? '/';
