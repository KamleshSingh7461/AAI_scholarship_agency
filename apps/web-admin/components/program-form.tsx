'use client';
import { useMemo, useState, type FormEvent, type ReactNode } from 'react';
import clsx from 'clsx';
import { findSport, SPORTS, type Currency } from '@aci/contracts';
import { fromMinorUnits, money, toMinorUnits } from '@aci/web-shared';
import { useAuth } from '@aci/web-shared/auth';
import { useApi } from '@aci/web-shared/hooks';
import { Alert, Button, Card, Checkbox, Field, Input, Select, Textarea } from '@aci/web-shared/ui';
import { MoreOptions } from '@/components/more-options';
import type { Paged, Program, University } from '@/lib/types';

const BEARERS = [
  ['UNIVERSITY', 'The university pays'],
  ['COMPANY', 'Alumni Connect India pays'],
  ['STUDENT', 'The student pays (not counted)'],
] as const;
/** A university promises what it gives itself. A cost we already agreed to pay stays as it is. */
const bearersFor = (rep: boolean, current: string) => BEARERS.filter(([v]) => !rep || v !== 'COMPANY' || current === 'COMPANY');

export type ProgramPayload = Record<string, unknown>;

/** This intake and the next ones. From August on, new scholarships are for the year after. */
function academicYears(current: string) {
  const now = new Date();
  const first = now.getFullYear() + (now.getMonth() >= 7 ? 1 : 0);
  const years = [0, 1, 2].map((i) => `${first + i}-${String((first + i + 1) % 100).padStart(2, '0')}`);
  return current && !years.includes(current) ? [current, ...years] : years;
}

const coverOf = (pct: string) => (Number(pct) === 50 ? 'HALF' : Number(pct) === 100 ? 'FULL' : 'OTHER');

/** What we call it until somebody types another name */
const suggestedName = (f: { tuitionCoveragePct: string; durationYears: string }) => {
  const cover = coverOf(f.tuitionCoveragePct);
  const part = cover === 'HALF' ? 'Half-fee' : cover === 'FULL' ? 'Full-fee' : `${Number(f.tuitionCoveragePct || 0)}% fee`;
  return `${part} sports scholarship (${f.durationYears} ${f.durationYears === '1' ? 'year' : 'years'})`;
};

function initial(p?: Program, universityId?: string, copy = false, rep = false) {
  const payer = rep ? 'UNIVERSITY' : 'COMPANY';
  const known = [...new Set((p?.eligibleSports ?? []).map(findSport).filter((x): x is (typeof SPORTS)[number] => !!x))] as string[];
  return {
    universityId: p?.universityId ?? universityId ?? '',
    /** null: use the suggested name */
    name: (copy && p ? `${p.name} (copy)` : p?.name ?? null) as string | null,
    description: p?.description ?? '',
    scholarshipType: p?.scholarshipType ?? 'ATHLETIC',
    durationYears: String(p?.durationYears ?? 4),
    academicYear: p?.academicYear ?? academicYears('')[0],
    intakeDate: p?.intakeDate?.slice(0, 10) ?? '',
    applicationOpensAt: p?.applicationOpensAt?.slice(0, 10) ?? '',
    applicationClosesAt: p?.applicationClosesAt?.slice(0, 10) ?? '',
    seatsTotal: String(p?.seatsTotal ?? 10),
    currency: p?.currency ?? 'INR',
    tuitionFull: p ? String(fromMinorUnits(p.tuitionFullPerYear)) : '',
    tuitionCoveragePct: p ? String(p.tuitionCoverageBps / 100) : '50',
    cover: coverOf(p ? String(p.tuitionCoverageBps / 100) : '50'),
    room: p?.roomPerYear ? String(fromMinorUnits(p.roomPerYear)) : '',
    food: p?.foodPerYear ? String(fromMinorUnits(p.foodPerYear)) : '',
    other: p?.otherPerYear ? String(fromMinorUnits(p.otherPerYear)) : '',
    otherCostsNote: p?.otherCostsNote ?? '',
    tuitionBorneBy: p?.tuitionBorneBy ?? 'UNIVERSITY',
    roomBorneBy: p?.roomBorneBy ?? payer,
    foodBorneBy: p?.foodBorneBy ?? payer,
    otherBorneBy: p?.otherBorneBy ?? 'STUDENT',
    // Known sports become ticks (old names such as "Swimming" tick their catalogue sport); anything else stays as free text.
    someSports: (p?.eligibleSports ?? []).length > 0,
    sports: known,
    otherSports: (p?.eligibleSports ?? []).filter((x) => !findSport(x)).join(', '),
    courses: p?.courses.join('\n') ?? '',
    minAge: p?.minAge ? String(p.minAge) : '',
    maxAge: p?.maxAge ? String(p.maxAge) : '',
    genderEligibility: p?.genderEligibility ?? 'ANY',
    eligibilityCriteria: p?.eligibilityCriteria ?? '',
  };
}

const bps = (pct: string) => Math.round(Number(pct || 0) * 100);
const lines = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean);
const list = (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean);

/** One choice out of a few, each with a line that says what it means */
function Choice({ legend, name, value, options, onChange, disabled }: { legend: string; name: string; value: string; options: { value: string; label: string; hint: string }[]; onChange: (v: string) => void; disabled?: boolean }) {
  return (
    <fieldset disabled={disabled}>
      <legend className="mb-2 text-sm font-medium text-slate-700">{legend}</legend>
      <div className={clsx('grid grid-cols-1 gap-2', options.length === 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2')}>
        {options.map((o) => (
          <label
            key={o.value}
            className={clsx(
              'flex items-start gap-3 rounded-[8px] px-4 py-3 focus-within:outline focus-within:outline-2 focus-within:outline-offset-2',
              disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer',
              value === o.value ? 'bg-white shadow-[inset_0_0_0_2px_var(--color-ink)]' : 'shadow-[inset_0_0_0_1px_rgb(18_17_16/0.15)]',
            )}
          >
            <input type="radio" name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} className="mt-1" />
            <span>
              <span className="block text-sm font-semibold text-slate-900">{o.label}</span>
              <span className="block text-xs text-slate-500">{o.hint}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

const Line = ({ label, children, strong }: { label: ReactNode; children: ReactNode; strong?: boolean }) => (
  <div className="flex items-baseline justify-between gap-4">
    <dt className={strong ? 'font-semibold' : 'text-slate-500'}>{label}</dt>
    <dd className={strong ? 'text-lg font-bold text-accent-700' : 'font-semibold'}>{children}</dd>
  </div>
);

/**
 * Create / edit form in three steps: the scholarship, what it is worth, who can apply. The panel beside it shows in
 * plain words what the athlete gets and pays. `send`: also send the new scholarship for approval.
 */
export function ProgramForm({ program, copyOf, universityId, onSubmit, frozen }: { program?: Program; /** Start from another scholarship */ copyOf?: Program; universityId?: string; onSubmit: (p: ProgramPayload, send: boolean) => Promise<void>; frozen?: boolean }) {
  const { user } = useAuth();
  const rep = user?.role === 'UNIVERSITY_REP';
  const [f, setF] = useState(() => initial(program ?? copyOf, universityId, !program && !!copyOf, rep));
  const [busy, setBusy] = useState<'save' | 'send' | null>(null);
  const [problem, setProblem] = useState('');
  const { data: unis } = useApi<Paged<University>>(rep ? null : '/universities', { pageSize: 100 });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const agencyPct = ((program ?? copyOf)?.agencyFee?.bps ?? 600) / 100;
  const name = f.name ?? suggestedName(f);

  const worth = useMemo(() => {
    const part = (v: string, bearer: string) => (bearer === 'STUDENT' ? 0 : toMinorUnits(v || '0'));
    const tuition = f.tuitionBorneBy === 'STUDENT' ? 0 : Math.round((toMinorUnits(f.tuitionFull || '0') * bps(f.tuitionCoveragePct)) / 10000);
    const extras = part(f.room, f.roomBorneBy) + part(f.food, f.foodBorneBy) + part(f.other, f.otherBorneBy);
    const annual = tuition + extras;
    return { cur: f.currency as Currency, tuition, extras, annual, total: annual * Number(f.durationYears || 0) };
  }, [f]);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const send = ((e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null)?.value === 'send';
    const sports = f.someSports ? [...SPORTS.filter((x) => f.sports.includes(x)), ...list(f.otherSports)] : [];
    const wrong =
      f.someSports && !sports.length ? 'Tick at least one sport, or choose "All sports".'
      : worth.annual <= 0 ? 'This scholarship is worth nothing yet. Fill in the tuition fee and how much of it is covered.'
      : f.minAge && f.maxAge && Number(f.minAge) > Number(f.maxAge) ? 'The youngest age is higher than the oldest age.'
      : f.applicationOpensAt && f.applicationClosesAt && f.applicationOpensAt > f.applicationClosesAt ? 'Applications close before they open. Check the two dates.'
      : '';
    setProblem(wrong);
    if (wrong) return;
    setBusy(send ? 'send' : 'save');
    try {
      // An emptied field is sent as null, so it is cleared (undefined would keep the old value).
      const payload: ProgramPayload = {
        universityId: f.universityId,
        name: name.trim(),
        description: f.description.trim() || null,
        scholarshipType: f.scholarshipType,
        // Athletes read this as "Full tuition", so it always follows the percentage.
        coverageType: Number(f.tuitionCoveragePct) === 100 ? 'FULL' : 'PARTIAL',
        academicYear: f.academicYear,
        intakeDate: f.intakeDate || null,
        applicationOpensAt: f.applicationOpensAt ? new Date(f.applicationOpensAt).toISOString() : null,
        applicationClosesAt: f.applicationClosesAt ? new Date(`${f.applicationClosesAt}T23:59:59+05:30`).toISOString() : null,
        eligibleSports: sports,
        courses: lines(f.courses),
        minAge: f.minAge ? Number(f.minAge) : null,
        maxAge: f.maxAge ? Number(f.maxAge) : null,
        genderEligibility: f.genderEligibility,
        eligibilityCriteria: f.eligibilityCriteria.trim() || null,
        // There is no application fee any more; the server still asks for the field.
        feeType: 'NONE',
        seatsTotal: Number(f.seatsTotal),
        otherCostsNote: f.otherCostsNote.trim() || null,
      };
      if (!frozen) {
        Object.assign(payload, {
          durationYears: Number(f.durationYears),
          currency: f.currency,
          tuitionFullPerYear: toMinorUnits(f.tuitionFull),
          tuitionCoverageBps: bps(f.tuitionCoveragePct),
          roomPerYear: toMinorUnits(f.room || '0'),
          foodPerYear: toMinorUnits(f.food || '0'),
          otherPerYear: toMinorUnits(f.other || '0'),
          tuitionBorneBy: f.tuitionBorneBy,
          roomBorneBy: f.roomBorneBy,
          foodBorneBy: f.foodBorneBy,
          otherBorneBy: f.otherBorneBy,
        });
      }
      await onSubmit(payload, send);
    } finally {
      setBusy(null);
    }
  };

  const sign = f.currency === 'USD' ? '$' : '₹';
  const moreFilled = [f.description, f.scholarshipType !== 'ATHLETIC', f.currency !== 'INR', f.tuitionBorneBy !== 'UNIVERSITY', f.intakeDate, f.applicationOpensAt, f.minAge, f.maxAge, f.eligibilityCriteria, f.otherCostsNote].filter(Boolean).length;
  const years = `${f.durationYears} ${f.durationYears === '1' ? 'year' : 'years'}`;

  return (
    <form onSubmit={submit} className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
      <div className="space-y-6">
        <Card title="1. The scholarship" subtitle="Which intake it is for, how long it runs and how many athletes can get it.">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {!rep && (
              <Field label="University" required className="sm:col-span-3">
                <Select aria-label="University" value={f.universityId} onChange={set('universityId')} required disabled={!!program}>
                  <option value="">Choose a university</option>
                  {unis?.items.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                </Select>
              </Field>
            )}
            <Field label="Starts in" required>
              <Select aria-label="Starts in" value={f.academicYear} onChange={set('academicYear')}>
                {academicYears((program ?? copyOf)?.academicYear ?? '').map((y) => <option key={y}>{y}</option>)}
              </Select>
            </Field>
            <Field label="Length" required>
              <Select aria-label="Length" value={f.durationYears} onChange={set('durationYears')} disabled={frozen}>
                {[1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n} {n === 1 ? 'year' : 'years'}</option>)}
              </Select>
            </Field>
            <Field label="Seats" required><Input aria-label="Seats" type="number" min={1} value={f.seatsTotal} onChange={set('seatsTotal')} required /></Field>
            <Field label="Name athletes see" required hint={f.name === null ? 'Suggested from your answers. Change it if you like.' : undefined} className="sm:col-span-3">
              <Input aria-label="Name athletes see" value={name} onChange={set('name')} required minLength={3} maxLength={200} />
            </Field>
          </div>
        </Card>

        <Card title="2. What it is worth" subtitle="This decides the value the athlete sees and signs for.">
          {frozen && <Alert tone="warning" className="mb-4">An athlete already has a seat, so the value and length cannot change. Use Copy to make a new scholarship with other values.</Alert>}
          <div className="space-y-5">
            <Choice
              legend="How much of the tuition fee is covered?"
              name="cover"
              value={f.cover}
              disabled={frozen}
              onChange={(cover) => setF({ ...f, cover: cover as typeof f.cover, tuitionCoveragePct: cover === 'HALF' ? '50' : cover === 'FULL' ? '100' : f.tuitionCoveragePct })}
              options={[
                { value: 'HALF', label: 'Half', hint: '50%. The athlete pays the rest.' },
                { value: 'FULL', label: 'Full', hint: '100%. No tuition fee to pay.' },
                { value: 'OTHER', label: 'Another share', hint: 'You type the percentage.' },
              ]}
            />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Field label={`Normal tuition fee per year (${sign})`} required hint="Before the scholarship" className="sm:col-span-2">
                <Input aria-label="Normal tuition fee per year" type="number" min={0} step="0.01" value={f.tuitionFull} onChange={set('tuitionFull')} required disabled={frozen} placeholder="80000" />
              </Field>
              {f.cover === 'OTHER' && (
                <Field label="Share covered (%)" required>
                  <Input aria-label="Share covered" type="number" min={0} max={100} step="0.01" value={f.tuitionCoveragePct} onChange={set('tuitionCoveragePct')} required disabled={frozen} />
                </Field>
              )}
            </div>
            <div>
              <p className="text-sm font-medium text-slate-700">Other costs per year ({sign})</p>
              <p className="mt-0.5 text-xs text-slate-500">Only if they are part of the scholarship. Leave empty if not.</p>
              <div className="mt-2 grid grid-cols-1 gap-4 sm:grid-cols-3">
                {(
                  [
                    ['room', 'roomBorneBy', 'Hostel'],
                    ['food', 'foodBorneBy', 'Food'],
                    ['other', 'otherBorneBy', 'Books, uniform, exams'],
                  ] as const
                ).map(([k, b, label]) => (
                  <div key={k} className="space-y-2">
                    <Field label={label}><Input aria-label={`${label} per year`} type="number" min={0} step="0.01" value={f[k]} onChange={set(k)} disabled={frozen} placeholder="0" /></Field>
                    {Number(f[k]) > 0 && (
                      <Select value={f[b]} aria-label={`Who pays: ${label}`} onChange={set(b)} disabled={frozen}>
                        {bearersFor(rep, f[b]).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                      </Select>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </Card>

        <Card title="3. Who can apply" subtitle="Only athletes who match can apply, so you get fewer wrong applications.">
          <div className="space-y-5">
            <Choice
              legend="Which sports?"
              name="sports"
              value={f.someSports ? 'SOME' : 'ALL'}
              onChange={(v) => setF({ ...f, someSports: v === 'SOME' })}
              options={[
                { value: 'ALL', label: 'All sports', hint: 'Any athlete can apply.' },
                { value: 'SOME', label: 'Only some sports', hint: 'You tick them.' },
              ]}
            />
            {f.someSports && (
              <div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {SPORTS.map((x) => (
                    <Checkbox
                      key={x}
                      label={x}
                      checked={f.sports.includes(x)}
                      onChange={(e) => setF({ ...f, sports: e.target.checked ? [...f.sports, x] : f.sports.filter((y) => y !== x) })}
                    />
                  ))}
                </div>
                {f.otherSports && (
                  <Field label="Sports not on the list" hint="Athletes choose from the list above, so nobody can match these." className="mt-4">
                    <Input aria-label="Sports not on the list" value={f.otherSports} onChange={set('otherSports')} />
                  </Field>
                )}
              </div>
            )}
            <Field label="Courses" hint="One per line. The athlete chooses one of them. Leave empty for all courses. If a course has another tuition fee, make a separate scholarship for it with Copy.">
              <Textarea aria-label="Courses" value={f.courses} onChange={set('courses')} rows={4} placeholder={'B.Tech Computer Science\nBBA\nB.P.Ed'} />
            </Field>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Open to">
                <Select aria-label="Open to" value={f.genderEligibility} onChange={set('genderEligibility')}>
                  <option value="ANY">Everyone</option>
                  <option value="MALE">Men only</option>
                  <option value="FEMALE">Women only</option>
                </Select>
              </Field>
              <Field label="Last day to apply" hint="Leave empty to keep it open."><Input aria-label="Last day to apply" type="date" value={f.applicationClosesAt} onChange={set('applicationClosesAt')} /></Field>
            </div>
          </div>
        </Card>

        <MoreOptions hint="Description, age limits, start dates and special cases. You can leave these empty." filled={moreFilled}>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Description" hint="Shown on the scholarship page." className="sm:col-span-2"><Textarea aria-label="Description" value={f.description} onChange={set('description')} maxLength={8000} /></Field>
            <Field label="Other conditions" hint="For example: state-level medal, or 60% in class 12." className="sm:col-span-2"><Textarea aria-label="Other conditions" value={f.eligibilityCriteria} onChange={set('eligibilityCriteria')} maxLength={4000} /></Field>
            <Field label="Youngest age"><Input aria-label="Youngest age" type="number" min={10} max={60} value={f.minAge} onChange={set('minAge')} /></Field>
            <Field label="Oldest age"><Input aria-label="Oldest age" type="number" min={10} max={60} value={f.maxAge} onChange={set('maxAge')} /></Field>
            <Field label="Applications open on" hint="Empty: as soon as it is published."><Input aria-label="Applications open on" type="date" value={f.applicationOpensAt} onChange={set('applicationOpensAt')} /></Field>
            <Field label="Course starts on" hint="Year 1 of the scholarship starts here."><Input aria-label="Course starts on" type="date" value={f.intakeDate} onChange={set('intakeDate')} /></Field>
            <Field label="Kind of scholarship">
              <Select aria-label="Kind of scholarship" value={f.scholarshipType} onChange={set('scholarshipType')}>
                {[['ATHLETIC', 'Sports'], ['ACADEMIC', 'Academic'], ['MERIT', 'Merit'], ['NEED_BASED', 'Need-based']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </Select>
            </Field>
            <Field label="Currency">
              <Select aria-label="Currency" value={f.currency} onChange={set('currency')} disabled={frozen}>
                <option value="INR">Rupees (₹)</option>
                <option value="USD">US dollars ($)</option>
              </Select>
            </Field>
            {(!rep || f.tuitionBorneBy !== 'UNIVERSITY') && (
              <Field label="Who gives the tuition share">
                <Select aria-label="Who gives the tuition share" value={f.tuitionBorneBy} onChange={set('tuitionBorneBy')} disabled={frozen}>{bearersFor(rep, f.tuitionBorneBy).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select>
              </Field>
            )}
            <Field label="Note about other costs" hint="Shown to athletes." className="sm:col-span-2"><Input aria-label="Note about other costs" value={f.otherCostsNote} onChange={set('otherCostsNote')} maxLength={500} placeholder="Exam fees are paid by the student." /></Field>
          </div>
        </MoreOptions>
      </div>

      <div className="space-y-4 xl:sticky xl:top-6 xl:self-start">
        <Card title="What the athlete gets">
          <dl className="space-y-3 text-sm">
            <Line label="Tuition covered per year">{money(worth.tuition, worth.cur)}</Line>
            {worth.extras > 0 && <Line label="Other costs per year">{money(worth.extras, worth.cur)}</Line>}
            <div className="border-t border-slate-100 pt-3"><Line label={`Total for ${years}`} strong>{money(worth.total, worth.cur)}</Line></div>
            <div className="space-y-3 border-t border-slate-100 pt-3">
              <Line label="Athlete pays to apply">Nothing</Line>
              {/* Between us and the athlete: not for a university. */}
              {!rep && <Line label={`Admin fee if awarded (${agencyPct}%)`}>{money(Math.round((worth.total * agencyPct) / 100), worth.cur)}</Line>}
            </div>
          </dl>
        </Card>
        {problem && <Alert tone="error">{problem}</Alert>}
        {program ? (
          <Button type="submit" size="lg" block loading={busy !== null}>Save changes</Button>
        ) : (
          <>
            <Button type="submit" value="send" size="lg" block loading={busy === 'send'} disabled={busy !== null}>Create and send for approval</Button>
            <Button type="submit" value="save" variant="secondary" block loading={busy === 'save'} disabled={busy !== null}>Save as draft</Button>
            <p className="text-xs text-slate-500">{rep ? 'Alumni Connect India checks it, then it goes on the website.' : 'A second person checks it, then it goes on the website.'}</p>
          </>
        )}
      </div>
    </form>
  );
}
