import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { annualValue, applyBps, hasRole, SPORTS } from '@aci/contracts';
import { useAuth } from '@/auth/auth-context';
import { api } from '@/lib/api';
import { changed, fromDmy, isLive, lines, money, toDmy, toMinorTyped, typed, withChanges, type Scholarship, type University } from '@/lib/catalogue';
import type { Page } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { Button, Card, ErrorState, Loader, NavRow, Notice, Row } from '@/ui/components';
import { Field } from '@/ui/field';
import { Choice, MultiChoice } from '@/ui/form';
import { Screen } from '@/ui/screen';
import { Text } from '@/ui/text';
import { colors, space } from '@/ui/theme';
import { useToast } from '@/ui/toast';

const PAYERS = [
  { value: 'UNIVERSITY', label: 'University' },
  { value: 'COMPANY', label: 'Alumni Connect India' },
  { value: 'STUDENT', label: 'Student' },
];
/** A university promises what it gives itself. A cost we already agreed to pay stays as it is. */
const payersFor = (rep: boolean, current: string) => PAYERS.filter((p) => !rep || p.value !== 'COMPANY' || current === 'COMPANY');
type Form = ReturnType<typeof start>;

function start(p: Scholarship | undefined, copy: boolean, rep: boolean) {
  const payer = rep ? 'UNIVERSITY' : 'COMPANY';
  return {
    allocationId: (!copy && p?.allocationId) || null,
    name: p ? (copy ? `${p.name} (copy)` : p.name) : '',
    description: p?.description ?? '',
    scholarshipType: p?.scholarshipType ?? 'ATHLETIC',
    coverageType: p?.coverageType ?? 'PARTIAL',
    years: String(p?.durationYears ?? 4),
    academicYear: p?.academicYear ?? '',
    seats: p ? String(p.seatsTotal) : '',
    intake: toDmy(p?.intakeDate),
    opens: toDmy(p?.applicationOpensAt),
    closes: toDmy(p?.applicationClosesAt),
    currency: p?.currency ?? 'INR',
    tuition: p ? typed(p.tuitionFullPerYear) : '',
    covered: p ? String(p.tuitionCoverageBps / 100) : '50',
    room: p ? typed(p.roomPerYear) : '',
    food: p ? typed(p.foodPerYear) : '',
    other: p ? typed(p.otherPerYear) : '',
    otherNote: p?.otherCostsNote ?? '',
    tuitionBy: p?.tuitionBorneBy ?? 'UNIVERSITY',
    roomBy: p?.roomBorneBy ?? payer,
    foodBy: p?.foodBorneBy ?? payer,
    otherBy: p?.otherBorneBy ?? 'STUDENT',
    sports: p?.eligibleSports ?? ([] as string[]),
    courses: p?.courses.join('\n') ?? '',
    gender: p?.genderEligibility ?? 'ANY',
    minAge: p?.minAge ? String(p.minAge) : '',
    maxAge: p?.maxAge ? String(p.maxAge) : '',
    criteria: p?.eligibilityCriteria ?? '',
  };
}

const whole = (s: string) => (/^\d+$/.test(s.trim()) ? Number(s) : null);
const dateAt = (s: string, time: string) => (s.trim() ? `${fromDmy(s)}T${time}+05:30` : null);
const bps = (s: string) => (/^\d{1,3}(\.\d{1,2})?$/.test(s.trim()) && Number(s) <= 100 ? Math.round(Number(s) * 100) : null);

/** The first thing that is not right yet, in words; null when it can be saved. */
function problem(f: Form): string | null {
  if (f.name.trim().length < 3) return 'Write the name.';
  if (!/^\d{4}-\d{2}$/.test(f.academicYear.trim())) return 'Write the academic year like 2027-28.';
  if (!whole(f.seats)) return 'Write how many seats there are.';
  for (const [k, v] of [['course start', f.intake], ['first day to apply', f.opens], ['last day to apply', f.closes]]) if (v.trim() && !fromDmy(v)) return `Write the ${k} like 31/05/2027.`;
  if ([f.tuition, f.room, f.food, f.other].some((x) => toMinorTyped(x) === null)) return 'Write amounts as numbers, like 150000.';
  if (!toMinorTyped(f.tuition)) return 'Write the full tuition per year.';
  if (bps(f.covered) === null) return 'Tuition covered is between 0 and 100 percent.';
  for (const x of [f.minAge, f.maxAge]) if (x.trim() && !(Number(x) >= 10 && Number(x) <= 60 && whole(x))) return 'An age is between 10 and 60.';
  return null;
}

/** What the server gets. Only called when `problem` found nothing. */
const body = (f: Form, locked: boolean) => ({
  allocationId: f.allocationId,
  name: f.name.trim(),
  description: f.description.trim() || null,
  scholarshipType: f.scholarshipType,
  coverageType: f.coverageType,
  academicYear: f.academicYear.trim(),
  seatsTotal: whole(f.seats)!,
  intakeDate: f.intake.trim() ? fromDmy(f.intake) : null,
  applicationOpensAt: dateAt(f.opens, '00:00:00'),
  applicationClosesAt: dateAt(f.closes, '23:59:59'),
  otherCostsNote: f.otherNote.trim() || null,
  eligibleSports: f.sports,
  courses: lines(f.courses),
  genderEligibility: f.gender,
  minAge: f.minAge.trim() ? Number(f.minAge) : null,
  maxAge: f.maxAge.trim() ? Number(f.maxAge) : null,
  eligibilityCriteria: f.criteria.trim() || null,
  ...(locked
    ? {}
    : {
        durationYears: Number(f.years),
        currency: f.currency,
        tuitionFullPerYear: toMinorTyped(f.tuition)!,
        tuitionCoverageBps: bps(f.covered)!,
        roomPerYear: toMinorTyped(f.room)!,
        foodPerYear: toMinorTyped(f.food)!,
        otherPerYear: toMinorTyped(f.other)!,
        tuitionBorneBy: f.tuitionBy,
        roomBorneBy: f.roomBy,
        foodBorneBy: f.foodBy,
        otherBorneBy: f.otherBy,
      }),
});

export default function EditScholarship() {
  const { id, from, universityId } = useLocalSearchParams<{ id?: string; /** Start from another scholarship */ from?: string; universityId?: string }>();
  const { user } = useAuth();
  const [chosen, setChosen] = useState(universityId ?? user?.universityId ?? undefined);
  const source = id ?? from;
  const { data, error, reload } = useApi<Scholarship>(source ? `/programs/${source}` : null);
  if (source && !data) return error ? <ErrorState message={error.message} onRetry={reload} /> : <Loader />;
  if (!source && !chosen) return <ChooseUniversity onChoose={setChosen} />;
  return <ScholarshipForm scholarship={id && data ? withChanges(data) : undefined} copyOf={id ? undefined : data} universityId={data?.universityId ?? chosen!} />;
}

function ChooseUniversity({ onChoose }: { onChoose: (id: string) => void }) {
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setQ(text.trim()), 400);
    return () => clearTimeout(t);
  }, [text]);
  const { data, error, reload } = useApi<Page<University>>('/universities', { q, pageSize: 25 });
  return (
    <Screen>
      <Stack.Screen options={{ title: 'New scholarship' }} />
      <Field label="Which university gives it?" placeholder="Search by name or city" value={text} onChangeText={setText} autoCorrect={false} />
      {data ? (
        <Card style={{ padding: 0 }}>
          {data.items.map((u, i) => (
            <NavRow key={u.id} first={i === 0} title={u.name} sub={u.city ?? undefined} onPress={() => onChoose(u.id)} />
          ))}
        </Card>
      ) : error ? (
        <ErrorState message={error.message} onRetry={reload} />
      ) : (
        <Loader />
      )}
    </Screen>
  );
}

function ScholarshipForm({ scholarship: p, copyOf, universityId }: { scholarship?: Scholarship; copyOf?: Scholarship; universityId: string }) {
  const toast = useToast();
  const { user } = useAuth();
  const rep = hasRole(user, 'UNIVERSITY_REP');
  const [first] = useState(() => start(p ?? copyOf, !p && !!copyOf, rep));
  const [f, setF] = useState(first);
  const [busy, setBusy] = useState(false);
  const allocations = useApi<{ id: string; academicYear: string; capacity: number; assignedToPrograms: number; status: string }[]>(`/universities/${universityId}/allocations`);
  const text = (k: keyof Form) => ({ value: f[k] as string, onChangeText: (v: string) => setF((x) => ({ ...x, [k]: v })) });
  const pick = (k: keyof Form) => ({ value: f[k] as string, onChange: (v: string) => setF((x) => ({ ...x, [k]: v })) });
  // Seats held or awarded: the value is in signed agreements
  const locked = !!p && p.seatsReserved + p.seatsAwarded > 0;
  const wrong = problem(f);
  const counted = (amount: string, by: string) => (by === 'STUDENT' ? 0 : (toMinorTyped(amount) ?? 0));
  const perYear = annualValue({ tuitionPerYear: applyBps(counted(f.tuition, f.tuitionBy), bps(f.covered) ?? 0), roomPerYear: counted(f.room, f.roomBy), foodPerYear: counted(f.food, f.foodBy), otherPerYear: counted(f.other, f.otherBy), durationYears: 1 });
  const open = allocations.data?.filter((a) => a.status === 'OPEN') ?? [];

  const save = async () => {
    setBusy(true);
    try {
      const now = body(f, locked);
      if (p) {
        const diff = changed(problem(first) ? ({} as typeof now) : body(first, locked), now);
        if (Object.keys(diff).length) {
          await api(`/programs/${p.id}`, { method: 'PATCH', body: diff });
          toast(isLive(p) ? 'Sent for approval' : 'Saved');
        }
        router.back();
      } else {
        const filled = Object.fromEntries(Object.entries(now).filter(([, v]) => v !== null));
        const made = await api<Scholarship>('/programs', { body: { ...filled, universityId, feeType: 'NONE' } });
        toast('Draft saved');
        router.replace({ pathname: '/catalogue/scholarship/[id]', params: { id: made.id } });
      }
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const cost = (label: string, amount: 'room' | 'food' | 'other', by: 'roomBy' | 'foodBy' | 'otherBy') => (
    <View style={{ gap: space.sm }}>
      <Field label={`${label} per year`} keyboardType="decimal-pad" placeholder="0" {...text(amount)} />
      <Choice label="Paid by" options={payersFor(rep, f[by])} {...pick(by)} />
    </View>
  );
  return (
    <Screen>
      <Stack.Screen options={{ title: p ? 'Edit scholarship' : 'New scholarship' }} />
      {p && isLive(p) ? <Text style={{ fontSize: 14.5, lineHeight: 21, color: colors.slate600 }}>This scholarship is public. Your changes wait until {rep ? 'Alumni Connect India' : 'a second person'} approves them.</Text> : null}
      <Card title="Basics">
        <View style={{ gap: space.lg }}>
          <Field label="Name" placeholder="Half-Fee Athletic Scholarship" maxLength={200} {...text('name')} />
          <Field label="Description" multiline maxLength={8000} {...text('description')} />
          <Choice label="Kind" options={['ATHLETIC', 'ACADEMIC', 'MERIT', 'NEED_BASED'].map((v) => ({ value: v, label: { ATHLETIC: 'Athletic', ACADEMIC: 'Academic', MERIT: 'Merit', NEED_BASED: 'Need based' }[v]! }))} {...pick('scholarshipType')} />
          <Choice label="Covers" options={[{ value: 'PARTIAL', label: 'Part of the costs' }, { value: 'FULL', label: 'All costs' }]} {...pick('coverageType')} />
          {locked ? null : <Choice label="Length in years" options={['1', '2', '3', '4', '5', '6'].map((v) => ({ value: v, label: v }))} {...pick('years')} />}
          <Field label="Academic year" placeholder="2027-28" maxLength={7} keyboardType="numbers-and-punctuation" {...text('academicYear')} />
          <Field label="Seats" keyboardType="number-pad" maxLength={6} {...text('seats')} />
          {open.length ? (
            <Choice
              label="Seats come from"
              options={[{ value: '', label: 'Not chosen' }, ...open.map((a) => ({ value: a.id, label: `${a.academicYear} (${a.capacity - a.assignedToPrograms} free)` }))]}
              value={f.allocationId ?? ''}
              onChange={(v) => setF((x) => ({ ...x, allocationId: v || null }))}
            />
          ) : null}
          <Field label="First day to apply" placeholder="DD/MM/YYYY" keyboardType="numbers-and-punctuation" maxLength={10} {...text('opens')} />
          <Field label="Last day to apply" placeholder="DD/MM/YYYY" keyboardType="numbers-and-punctuation" maxLength={10} {...text('closes')} />
          <Field label="Course starts on" placeholder="DD/MM/YYYY" keyboardType="numbers-and-punctuation" maxLength={10} {...text('intake')} />
        </View>
      </Card>
      {locked ? (
        <Notice title="Value and length are locked">Seats are held or awarded, so these are in signed agreements. Use Copy to make a new scholarship with other values.</Notice>
      ) : (
        <Card title="Value">
          <View style={{ gap: space.lg }}>
            <Choice label="Currency" options={[{ value: 'INR', label: 'Rupees ₹' }, { value: 'USD', label: 'US dollars $' }]} {...pick('currency')} />
            <Field label="Full tuition per year" keyboardType="decimal-pad" {...text('tuition')} />
            <Field label="Part of the tuition covered, in percent" keyboardType="decimal-pad" maxLength={6} {...text('covered')} />
            <Choice label="Tuition paid by" options={payersFor(rep, f.tuitionBy)} {...pick('tuitionBy')} />
            {cost('Hostel', 'room', 'roomBy')}
            {cost('Food', 'food', 'foodBy')}
            {cost('Other costs', 'other', 'otherBy')}
            <View>
              <Row label="Scholarship per year" value={money(perYear, f.currency)} />
              <Row label="All years together" value={money(perYear * Number(f.years), f.currency)} last />
            </View>
          </View>
        </Card>
      )}
      <Card title="Who can apply">
        <View style={{ gap: space.lg }}>
          <MultiChoice label="Sports" hint="None chosen means all sports" options={SPORTS} value={f.sports} onChange={(sports) => setF((x) => ({ ...x, sports }))} />
          <Choice label="Gender" options={[{ value: 'ANY', label: 'Any' }, { value: 'MALE', label: 'Male' }, { value: 'FEMALE', label: 'Female' }]} {...pick('gender')} />
          <View style={{ flexDirection: 'row', gap: space.md }}>
            <View style={{ flex: 1 }}>
              <Field label="Lowest age" keyboardType="number-pad" maxLength={2} {...text('minAge')} />
            </View>
            <View style={{ flex: 1 }}>
              <Field label="Highest age" keyboardType="number-pad" maxLength={2} {...text('maxAge')} />
            </View>
          </View>
          <Field label="Courses" multiline hint="One per line. The athlete has to choose one of these; leave it empty for all courses. Courses with other tuition fees need their own scholarship: save this one, then use Copy." {...text('courses')} />
          <Field label="Other rules" multiline maxLength={4000} {...text('criteria')} />
          <Field label="Note on other costs" hint="Athletes see this" maxLength={500} {...text('otherNote')} />
        </View>
      </Card>
      {wrong ? <Text style={{ fontSize: 14.5, color: colors.brand700, fontWeight: '700' }}>{wrong}</Text> : null}
      <Button title={p ? 'Save' : 'Save as draft'} loading={busy} disabled={!!wrong} onPress={() => void save()} />
    </Screen>
  );
}
