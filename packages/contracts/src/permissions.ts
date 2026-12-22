import { Role } from './enums';

/**
 * What each role may do. The server checks these on every request (AuthGuard + @Can); the web portal and the staff
 * app read the same list only to decide what to show. SUPER_ADMIN may do everything.
 *
 * "Two-person" actions also need a different person from the one who prepared them: see the *.publish and
 * awards.confirm permissions and the checks in the owning service.
 */
export const PERMISSIONS = [
  // WhatsApp
  'inbox.use',
  'inbox.manage',
  // Athletes and their files
  'athletes.basics',
  'athletes.profile',
  'athletes.verify',
  'documents.personal',
  'documents.delete',
  // Universities and scholarships
  'catalogue.read',
  'catalogue.edit',
  /** A university's own scholarships: it prepares them, our team publishes */
  'catalogue.propose',
  'catalogue.publish',
  'universities.profile',
  'partnerships.read',
  'partnerships.manage',
  // Applications and awards
  'requests.manage',
  'requests.answer',
  'applications.read',
  'applications.review',
  'applications.create',
  'awards.read',
  'awards.record',
  'awards.confirm',
  'awards.manage',
  'awards.registration',
  'awards.remind',
  'agreements.read',
  'agreements.remind',
  'agreements.manage',
  // Money
  'payments.read',
  'payments.refund',
  'fees.settle',
  'finance.read',
  'reports.read',
  // Messages and staff
  'messages.templates',
  'messages.logs',
  'messages.send',
  'staff.manage',
  /** A university's own portal logins */
  'team.manage',
  'audit.read',
] as const;
export type Permission = (typeof PERMISSIONS)[number];

/** A university's own work. Our team has its own screens for it, so not even an admin has these. */
const UNIVERSITY_ONLY: readonly Permission[] = ['requests.answer', 'team.manage'];
const OUR_PERMISSIONS = PERMISSIONS.filter((p) => !UNIVERSITY_ONLY.includes(p));

export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  SUPER_ADMIN: OUR_PERMISSIONS,
  ADMIN: OUR_PERMISSIONS,
  REVIEWER: [
    'athletes.basics',
    'athletes.profile',
    'athletes.verify',
    'documents.personal',
    'catalogue.read',
    'partnerships.read',
    'requests.manage',
    'applications.read',
    'applications.review',
    'awards.read',
    'awards.remind',
    'agreements.read',
    'agreements.remind',
    'messages.logs',
    'messages.send',
  ],
  FINANCE: [
    'athletes.basics',
    'catalogue.read',
    'partnerships.read',
    'applications.read',
    'awards.read',
    'awards.registration',
    'agreements.read',
    'payments.read',
    'payments.refund',
    'fees.settle',
    'finance.read',
    'reports.read',
    'messages.logs',
  ],
  SUPPORT: ['inbox.use', 'athletes.basics'],
  CATALOGUE_EDITOR: ['catalogue.read', 'catalogue.edit'],
  // For the head of a university; colleagues have a part of it (UNIVERSITY_DUTIES). Every one of these is also limited
  // to the person's own university by the service.
  UNIVERSITY_REP: [
    'catalogue.propose',
    'requests.answer',
    'team.manage',
    'athletes.basics',
    'athletes.profile',
    'documents.personal',
    'catalogue.read',
    'universities.profile',
    'partnerships.read',
    'applications.read',
    'awards.read',
    'awards.record',
    'awards.registration',
    'agreements.read',
  ],
  EMPLOYEE: [],
  ATHLETE: [],
};

/**
 * What one person at a university may do. The head (registrar or director) is set up by our team and gives the others
 * their duties; somebody without any duty can only look. Everything stays limited to their own university.
 */
export const UNIVERSITY_DUTIES = ['HEAD', 'APPLICATIONS', 'STUDENTS', 'SCHOLARSHIPS', 'PAGE'] as const;
export type UniversityDuty = (typeof UNIVERSITY_DUTIES)[number];
/** What the head can give to others */
export const UNIVERSITY_STAFF_DUTIES = ['APPLICATIONS', 'STUDENTS', 'SCHOLARSHIPS', 'PAGE'] as const satisfies readonly UniversityDuty[];
export const UNIVERSITY_DUTY_TEXT: Record<UniversityDuty, { label: string; hint: string }> = {
  HEAD: { label: 'Head', hint: 'Everything, and the logins of colleagues' },
  APPLICATIONS: { label: 'Applications', hint: "See athletes' documents, approve or reject, answer requests" },
  STUDENTS: { label: 'Students', hint: 'Confirm awards, see signed papers and renewals' },
  SCHOLARSHIPS: { label: 'Scholarships', hint: 'Propose scholarships, seats and courses' },
  PAGE: { label: 'Public page', hint: 'Edit the page athletes and parents see' },
};

const VIEW_ONLY: readonly Permission[] = ['athletes.basics', 'catalogue.read', 'applications.read', 'awards.read'];
const DUTY_PERMISSIONS: Record<UniversityDuty, readonly Permission[]> = {
  HEAD: ROLE_PERMISSIONS.UNIVERSITY_REP,
  APPLICATIONS: ['athletes.profile', 'documents.personal', 'awards.record', 'requests.answer'],
  STUDENTS: ['athletes.profile', 'documents.personal', 'awards.registration', 'agreements.read'],
  SCHOLARSHIPS: ['catalogue.propose'],
  PAGE: ['universities.profile'],
};
/** Unknown duties count for nothing, so a login never gets more than was meant. */
const universityPermissions = (duties: readonly string[] | null | undefined): readonly Permission[] => [
  ...VIEW_ONLY,
  ...(duties ?? []).flatMap((d) => DUTY_PERMISSIONS[d as UniversityDuty] ?? []),
];

/** In the staff app these also need a phone an admin approved for ID checks. */
export const APPROVED_PHONE_PERMISSIONS: readonly Permission[] = ['athletes.profile', 'athletes.verify', 'documents.personal'];

/** A signed-in person's roles. Tokens and accounts from before people could hold several have only `role`. */
export const rolesOf = (u: { role?: string | null; roles?: readonly string[] | null } | null | undefined): Role[] =>
  !u ? [] : ((u.roles?.length ? [...u.roles] : u.role ? [u.role] : []) as Role[]);

export const hasRole = (u: Parameters<typeof rolesOf>[0], ...roles: Role[]): boolean => rolesOf(u).some((r) => roles.includes(r));

/** `phoneNotApproved`: signed in with the staff app on a phone that is not approved for ID checks. */
export const can = (u: (NonNullable<Parameters<typeof rolesOf>[0]> & { phoneNotApproved?: boolean; universityAccess?: readonly string[] | null }) | null | undefined, ...any: Permission[]): boolean => {
  const open = u?.phoneNotApproved ? any.filter((p) => !APPROVED_PHONE_PERMISSIONS.includes(p)) : any;
  return rolesOf(u).some((r) => {
    const has = r === Role.UNIVERSITY_REP ? universityPermissions(u?.universityAccess) : ROLE_PERMISSIONS[r];
    return open.some((p) => has?.includes(p));
  });
};
