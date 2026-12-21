import { can, hasRole, type Permission } from '@aci/contracts';

export { shouldLock } from '../../../staff-mobile/src/lib/rules.ts';

type Person = (NonNullable<Parameters<typeof can>[0]> & { universityId?: string | null }) | null | undefined;

/** Only logins that belong to a university. */
export const mayUseApp = (u: Person) => hasRole(u, 'UNIVERSITY_REP') && !!u?.universityId;

export type AreaPath = '/applications' | '/requests' | '/students' | '/scholarships' | '/page' | '/renewals' | '/paperwork' | '/seats' | '/team';
export interface Area {
  title: string;
  sub: string;
  icon: 'document-text-outline' | 'paper-plane-outline' | 'people-outline' | 'ribbon-outline' | 'globe-outline' | 'refresh-outline' | 'create-outline' | 'calendar-outline' | 'key-outline';
  needs: Permission;
  path: AreaPath;
}

/** In the order of a university's day; the first three this person has are tabs, the rest is under More. */
const AREAS: Area[] = [
  { title: 'Applications', sub: 'Athletes sent to you: approve or reject', icon: 'document-text-outline', needs: 'applications.read', path: '/applications' },
  { title: 'Athlete requests', sub: 'Athletes who would like to join you', icon: 'paper-plane-outline', needs: 'requests.answer', path: '/requests' },
  { title: 'Students', sub: 'Everybody with a scholarship from you', icon: 'people-outline', needs: 'awards.read', path: '/students' },
  { title: 'Scholarships', sub: 'What you offer: value, courses and seats', icon: 'ribbon-outline', needs: 'catalogue.read', path: '/scholarships' },
  { title: 'Yearly renewals', sub: 'Who has to register again, and by when', icon: 'refresh-outline', needs: 'awards.read', path: '/renewals' },
  { title: 'Signed papers', sub: 'Scholarship agreements of your students', icon: 'create-outline', needs: 'agreements.read', path: '/paperwork' },
  { title: 'Seats and agreements', sub: 'What you agreed with Alumni Connect India', icon: 'calendar-outline', needs: 'catalogue.read', path: '/seats' },
  { title: 'Public page', sub: 'What athletes and parents see about you', icon: 'globe-outline', needs: 'catalogue.read', path: '/page' },
  { title: 'Team', sub: 'Who signs in, and what each one may do', icon: 'key-outline', needs: 'team.manage', path: '/team' },
];
/** What this person's duties give them. The server checks every action again. */
export const areasFor = (u: Person) => AREAS.filter((a) => can(u, a.needs));
export const tabsFor = (u: Person): AreaPath[] => areasFor(u).slice(0, 3).map((a) => a.path);

/** Screens a push message may open. */
const PUSH_PATHS = ['/applications', '/requests', '/students', '/renewals'] as const;
export const pushPath = (p: unknown): '/' | (typeof PUSH_PATHS)[number] => PUSH_PATHS.find((x) => x === p) ?? '/';
