/** Words and choices of the short form athletes fill in before applying, shared by the web portal, the app and the services. */

export const CURRENT_CLASSES = [
  { value: 'CLASS_9_OR_BELOW', label: 'Class 9 or below' },
  { value: 'CLASS_10', label: 'Class 10' },
  { value: 'CLASS_11', label: 'Class 11' },
  { value: 'CLASS_12', label: 'Class 12' },
  { value: 'PASSED_12', label: 'Passed Class 12' },
  { value: 'DIPLOMA', label: 'Diploma or ITI' },
  { value: 'GRADUATION', label: 'In college' },
  { value: 'GRADUATED', label: 'Graduated' },
] as const;
export const currentClassLabel = (v?: string | null) => CURRENT_CLASSES.find((c) => c.value === v)?.label ?? null;

export const LEVEL_OPTIONS = [
  { value: 'NATIONAL', label: 'National' },
  { value: 'STATE', label: 'State' },
  { value: 'DISTRICT', label: 'District or zone' },
  { value: 'NONE', label: 'School, club or just starting' },
] as const;

/** Change the version whenever the wording changes: it is stored with each application. */
export const SHARE_CONSENT_VERSION = '2026-12-19';
export function shareConsentText(university: string, minor: boolean): string {
  const what = `may share ${minor ? "the athlete's" : 'my'} name, age, contact details, photo, city, class and sports record with ${university} for this application.`;
  return minor ? `I am the athlete's parent or guardian and I agree that Alumni Connect India ${what}` : `I agree that Alumni Connect India ${what}`;
}

/** An athlete's application to a university without a listed scholarship. */
export const UNIVERSITY_REQUEST_STATUSES = ['NEW', 'IN_REVIEW', 'SENT', 'INTERESTED', 'NOT_SELECTED', 'CONVERTED', 'WITHDRAWN'] as const;
export type UniversityRequestStatus = (typeof UNIVERSITY_REQUEST_STATUSES)[number];
/** Still open: the athlete can withdraw it, and it counts towards the free limits. */
export const OPEN_REQUEST_STATUSES: readonly string[] = ['NEW', 'IN_REVIEW', 'SENT', 'INTERESTED'];
/** What the athlete reads. */
export const UNIVERSITY_REQUEST_LABEL: Record<UniversityRequestStatus, string> = {
  NEW: 'Applied',
  IN_REVIEW: 'Our team is checking',
  SENT: 'Sent to the university',
  INTERESTED: 'University is interested',
  NOT_SELECTED: 'Not selected',
  CONVERTED: 'Moved to scholarship application',
  WITHDRAWN: 'Withdrawn',
};

/** The course as the scholarship lists it, or undefined when it is not one of them. Capitals and extra spaces do not matter. */
export function courseOffered(courses: readonly string[], choice: string | null | undefined): string | undefined {
  const plain = (x: string) => x.trim().replace(/\s+/g, ' ').toLowerCase();
  return choice ? courses.find((c) => plain(c) === plain(choice)) : undefined;
}

/** A clean list: trimmed, and each course once. */
export function courseList(courses: readonly string[]): string[] {
  const out: string[] = [];
  for (const c of courses.map((x) => x.trim().replace(/\s+/g, ' ')).filter(Boolean)) if (!courseOffered(out, c)) out.push(c);
  return out;
}
