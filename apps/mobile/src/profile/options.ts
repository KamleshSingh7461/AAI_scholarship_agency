import type { Option } from '@/ui/form';

/** Same lists as the web sign-up (apps/web-student/components/onboarding/steps.tsx); keep them in step. */
const opts = (xs: string[]): Option[] => xs.map((x) => ({ value: x, label: x }));

export const INDIAN_STATES = opts([
  'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jharkhand', 'Karnataka', 'Kerala',
  'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura',
  'Uttar Pradesh', 'Uttarakhand', 'West Bengal', 'Andaman and Nicobar Islands', 'Chandigarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Jammu and Kashmir',
  'Ladakh', 'Lakshadweep', 'Puducherry',
]);

export const SPORTS = opts(['Athletics', 'Badminton', 'Basketball', 'Boxing', 'Cricket', 'Football', 'Hockey', 'Kabaddi', 'Kho-Kho', 'Shooting', 'Swimming', 'Table Tennis', 'Tennis', 'Volleyball', 'Weightlifting', 'Wrestling', 'Other']);

export const GENDERS: Option[] = [
  { value: 'MALE', label: 'Male' },
  { value: 'FEMALE', label: 'Female' },
  { value: 'OTHER', label: 'Other' },
  { value: 'PREFER_NOT_TO_SAY', label: 'Prefer not to say' },
];

export const STREAMS = opts(['Science', 'Commerce', 'Arts', 'Vocational']);

export const SCORE_TYPES: Option[] = [
  { value: 'PERCENTAGE', label: 'Percentage' },
  { value: 'GRADE', label: 'Grade' },
  { value: 'CGPA', label: 'CGPA' },
];

export const FITNESS_LEVELS: Option[] = [
  { value: 'BEGINNER', label: 'Beginner' },
  { value: 'INTERMEDIATE', label: 'Intermediate' },
  { value: 'ELITE', label: 'Elite' },
];

export const RANKING_LEVELS: Option[] = [
  { value: 'NATIONAL', label: 'National' },
  { value: 'STATE', label: 'State' },
  { value: 'DISTRICT', label: 'District' },
  { value: 'NONE', label: 'Not ranked' },
];

export const AGE_GROUPS: Option[] = [
  { value: 'U14', label: 'U14' },
  { value: 'U17', label: 'U17' },
  { value: 'U19', label: 'U19' },
  { value: 'SENIOR', label: 'Senior' },
];

export const DESIGNATIONS: Option[] = [
  { value: 'COACH', label: 'Coach' },
  { value: 'TRAINER', label: 'Trainer' },
  { value: 'TEACHER', label: 'Teacher' },
  { value: 'SPORTS_OFFICIAL', label: 'Sports official' },
  { value: 'OTHER', label: 'Other' },
];

/** [type, label, required] */
export const DOC_GROUPS: { title: string; items: [string, string, boolean][] }[] = [
  {
    title: 'Mandatory documents',
    items: [
      ['PROFILE_PHOTO', 'Profile photo (passport size)', true],
      ['GOVT_ID', 'Government ID (Aadhaar / Passport / PAN)', true],
      ['DOB_PROOF', 'Date of birth proof (Birth / SSC certificate)', true],
      ['ADDRESS_PROOF', 'Address proof (Aadhaar / utility bill)', true],
    ],
  },
  {
    title: 'Sports documents',
    items: [
      ['SPORTS_ID', 'Sports ID / federation card', false],
      ['PERFORMANCE_CERTIFICATE', 'Performance / achievement certificates', false],
      ['COACH_RECOMMENDATION', 'Coach recommendation letter', false],
      ['MEDICAL_FITNESS', 'Medical fitness certificate', false],
      ['INJURY_RECORDS', 'Injury / medical records', false],
      ['PLAYER_CONTRACT', 'Player contract (club / academy)', false],
    ],
  },
  {
    title: 'Academic documents',
    items: [
      ['MARKSHEET_10', 'High school marksheet (10th)', false],
      ['MARKSHEET_12', 'Intermediate marksheet (12th)', false],
      ['GRADUATION_CERTIFICATE', 'Graduation certificate / bonafide', false],
      ['STUDENT_ID_CARD', 'Student ID card', false],
    ],
  },
];

export const DOC_LABEL: Record<string, string> = {
  ...Object.fromEntries(DOC_GROUPS.flatMap((g) => g.items.map(([t, l]) => [t, l]))),
  MEDICAL_CLEARANCE: 'Medical clearance',
  COACH_CERTIFICATION: 'Coach certification',
  GUARDIAN_ID: 'Guardian ID',
};

export const AGREEMENT_LABEL: Record<string, string> = {
  SCHOLARSHIP_AWARD: 'Scholarship Award Agreement',
  AGENCY: 'Athlete Representation Agreement',
  SCHOLARSHIP_RENEWAL: 'Scholarship Agreement (Renewal)',
  AGENCY_RENEWAL: 'Athlete Representation Agreement (Renewal)',
};

// ---- dates: the API uses YYYY-MM-DD, people type DD/MM/YYYY ----

export function isoToDmy(iso: string | null | undefined): string {
  if (!iso) return '';
  const [y, m, d] = iso.slice(0, 10).split('-');
  return y && m && d ? `${d}/${m}/${y}` : '';
}

/** Returns YYYY-MM-DD, or null if it is not a real date. */
export function dmyToIso(dmy: string): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(dmy.trim());
  if (!m) return null;
  const [, d, mo, y] = m;
  const dt = new Date(Date.UTC(+y, +mo - 1, +d));
  if (dt.getUTCFullYear() !== +y || dt.getUTCMonth() !== +mo - 1 || dt.getUTCDate() !== +d) return null;
  return `${y}-${mo}-${d}`;
}

/** Inserts the slashes while typing: 14052006 -> 14/05/2006. */
export function maskDmy(input: string): string {
  const d = input.replace(/\D/g, '').slice(0, 8);
  return [d.slice(0, 2), d.slice(2, 4), d.slice(4, 8)].filter(Boolean).join('/');
}

export function ageFromIso(iso: string | null): number | null {
  if (!iso) return null;
  const d = new Date(iso);
  const now = new Date();
  let a = now.getFullYear() - d.getFullYear();
  if (now.getMonth() < d.getMonth() || (now.getMonth() === d.getMonth() && now.getDate() < d.getDate())) a--;
  return a;
}

/** Drops empty values so optional fields are left out of the request, like the web form does. */
export function compact<T extends object>(o: T): Partial<T> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== '' && v !== null && v !== undefined)) as Partial<T>;
}
