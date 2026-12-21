'use client';
import { UNIVERSITY_DUTY_TEXT, UNIVERSITY_STAFF_DUTIES, type UniversityDuty } from '@aci/contracts';
import { Checkbox } from '@aci/web-shared/ui';

/** What a university login may do, in a few words. */
export const dutiesText = (d: string[] | undefined) => (d?.length ? d.map((x) => UNIVERSITY_DUTY_TEXT[x as UniversityDuty]?.label ?? x).join(', ') : 'View only');

/** `withHead`: our own team also sets up the head of a university; the head cannot make another one. */
export function DutyPicker({ value, onChange, withHead }: { value: string[]; onChange: (v: string[]) => void; withHead?: boolean }) {
  const head = value.includes('HEAD');
  const row = (d: UniversityDuty, checked: boolean, disabled: boolean, set: (on: boolean) => void) => (
    <div key={d}>
      <Checkbox label={UNIVERSITY_DUTY_TEXT[d].label} checked={checked} disabled={disabled} onChange={(e) => set(e.target.checked)} />
      <p className="ml-7 text-xs text-slate-500">{UNIVERSITY_DUTY_TEXT[d].hint}</p>
    </div>
  );
  return (
    <fieldset className="space-y-3">
      <legend className="mb-2 text-sm font-semibold text-slate-900">What may this person do?</legend>
      {withHead && row('HEAD', head, false, (on) => onChange(on ? ['HEAD'] : []))}
      {UNIVERSITY_STAFF_DUTIES.map((d) => row(d, head || value.includes(d), head, (on) => onChange(on ? [...value, d] : value.filter((x) => x !== d))))}
      <p className="text-xs text-slate-500">With nothing ticked they can look at applications, students and scholarships, without documents, contact details or changes.</p>
    </fieldset>
  );
}
