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
  icon: 'search-outline' | 'paper-plane-outline' | 'checkmark-done-outline' | 'chatbubbles-outline' | 'id-card-outline' | 'school-outline' | 'phone-portrait-outline' | 'people-outline' | 'document-text-outline' | 'ribbon-outline' | 'create-outline' | 'refresh-outline';
  /** Any one of these */
  needs: Permission[];
  path: '/athletes' | '/requests' | '/phones' | '/staff' | '/chats' | '/checks' | '/catalogue' | '/approvals' | '/applications' | '/students' | '/paperwork' | '/renewals';
}

export type WorkPath = Area['path'] | '/reminders';

const AREAS: Area[] = [
  { key: 'chats', title: 'WhatsApp chats', sub: 'Read and answer messages', icon: 'chatbubbles-outline', needs: ['inbox.use'], path: '/chats' },
  { key: 'athletes', title: 'Find an athlete', sub: 'Who it is and what is still missing', icon: 'search-outline', needs: ['athletes.basics'], path: '/athletes' },
  { key: 'requests', title: 'University requests', sub: 'Send athletes to universities and record the answers', icon: 'paper-plane-outline', needs: ['requests.manage'], path: '/requests' },
  { key: 'ids', title: 'ID checks', sub: 'Check documents and profiles', icon: 'id-card-outline', needs: ['athletes.verify'], path: '/checks' },
  { key: 'applications', title: 'Applications', sub: 'Check them and send them to the university', icon: 'document-text-outline', needs: ['applications.read'], path: '/applications' },
  { key: 'students', title: 'Students', sub: 'Everybody with a scholarship', icon: 'ribbon-outline', needs: ['awards.read'], path: '/students' },
  { key: 'paperwork', title: 'Paperwork', sub: 'Agreements: who has signed and who has not', icon: 'create-outline', needs: ['agreements.read'], path: '/paperwork' },
  { key: 'renewals', title: 'Yearly renewals', sub: 'Who has to register again, and by when', icon: 'refresh-outline', needs: ['awards.read'], path: '/renewals' },
  { key: 'catalogue', title: 'Universities and scholarships', sub: 'What they offer, seats and contacts', icon: 'school-outline', needs: ['catalogue.read', 'catalogue.edit'], path: '/catalogue' },
  { key: 'approvals', title: 'Approvals', sub: 'Universities, scholarships and refunds that need a second person', icon: 'checkmark-done-outline', needs: ['catalogue.publish', 'payments.refund'], path: '/approvals' },
  { key: 'phones', title: 'Staff phones', sub: 'Approve phones for ID checks, sign a phone out', icon: 'phone-portrait-outline', needs: ['staff.manage'], path: '/phones' },
  { key: 'staff', title: 'Block a person', sub: 'For a lost phone or somebody who left', icon: 'people-outline', needs: ['staff.manage'], path: '/staff' },
];
/** What this person's roles give them. The server checks every action again. */
export const areasFor = (u: Person) => AREAS.filter((a) => can(u, ...a.needs));

/** The parts used all day get a tab, at most two so that every label fits; the rest is under More. */
const TAB_ORDER: Area['path'][] = ['/chats', '/requests', '/athletes'];
export const tabsFor = (u: Person): Area['path'][] => {
  const roles = rolesOf(u);
  // Somebody who answers chats and also checks IDs: these two are their day
  if (roles.includes('SUPPORT') && roles.includes('REVIEWER')) return ['/chats', '/checks'];
  return TAB_ORDER.filter((p) => areasFor(u).some((a) => a.path === p)).slice(0, 2);
};

/** Screens a push message may open. */
const PUSH_PATHS = ['/phones', '/chats', '/checks', '/approvals', '/reminders', '/applications', '/applications?tab=CONFIRM', '/requests', '/requests?tab=INTERESTED', '/requests?tab=NOT_SELECTED', '/renewals', '/students?tab=DISPUTED'] as const;
export const pushPath = (p: unknown): '/' | (typeof PUSH_PATHS)[number] => PUSH_PATHS.find((x) => x === p) ?? '/';
