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
  'catalogue.publish',
  'universities.profile',
  'partnerships.read',
  'partnerships.manage',
  // Applications and awards
  'requests.manage',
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
  'audit.read',
] as const;
export type Permission = (typeof PERMISSIONS)[number];

export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  SUPER_ADMIN: PERMISSIONS,
  ADMIN: PERMISSIONS,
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
  // Every one of these is also limited to the rep's own university by the service.
  UNIVERSITY_REP: [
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

/** In the staff app these also need a phone an admin approved for ID checks. */
export const APPROVED_PHONE_PERMISSIONS: readonly Permission[] = ['athletes.profile', 'athletes.verify', 'documents.personal'];

/** A signed-in person's roles. Tokens and accounts from before people could hold several have only `role`. */
export const rolesOf = (u: { role?: string | null; roles?: readonly string[] | null } | null | undefined): Role[] =>
  !u ? [] : ((u.roles?.length ? [...u.roles] : u.role ? [u.role] : []) as Role[]);

export const hasRole = (u: Parameters<typeof rolesOf>[0], ...roles: Role[]): boolean => rolesOf(u).some((r) => roles.includes(r));

/** `phoneNotApproved`: signed in with the staff app on a phone that is not approved for ID checks. */
export const can = (u: (NonNullable<Parameters<typeof rolesOf>[0]> & { phoneNotApproved?: boolean }) | null | undefined, ...any: Permission[]): boolean => {
  const open = u?.phoneNotApproved ? any.filter((p) => !APPROVED_PHONE_PERMISSIONS.includes(p)) : any;
  return rolesOf(u).some((r) => open.some((p) => ROLE_PERMISSIONS[r]?.includes(p)));
};
