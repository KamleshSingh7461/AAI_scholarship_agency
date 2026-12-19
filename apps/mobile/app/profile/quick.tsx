import { COUNTRIES, splitE164 } from '@aci/contracts';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { api } from '@/lib/api';
import { getQuiz } from '@/lib/quiz';
import type { MeResponse } from '@/lib/types';
import { FileRow } from '@/profile/file-row';
import { ageFromIso, compact, DESIGNATIONS, dmyToIso, GENDERS, INDIAN_STATES, isoToDmy, maskDmy, SPORTS } from '@/profile/options';
import { StepScreen } from '@/profile/step-screen';
import { useMe } from '@/profile/use-me';
import { Button, ErrorState, Loader, Notice } from '@/ui/components';
import { COUNTRY_OPTIONS } from '@/ui/country-code';
import { Section, SelectField, TextField } from '@/ui/form';
import { space } from '@/ui/theme';
import { useToast } from '@/ui/toast';

const DOCS: [string, string][] = [
  ['GOVT_ID', 'Government ID (Aadhaar, passport or PAN)'],
  ['DOB_PROOF', 'Date of birth proof (birth or 10th certificate)'],
  ['ADDRESS_PROOF', 'Address proof (Aadhaar or utility bill)'],
];

/** The short registration form: only what is still missing, as the server reports it (completeness.progress). */
export default function QuickScreen() {
  const me = useMe();
  if (!me.data) return me.error ? <ErrorState message={me.error.message} onRetry={me.reload} /> : <Loader />;
  return <QuickForm me={me.data} locked={me.locked} refresh={me.refresh} />;
}

function QuickForm({ me, locked, refresh }: { me: MeResponse; locked: boolean; refresh: () => Promise<unknown> | void }) {
  const router = useRouter();
  const toast = useToast();
  const p = me.profile;
  // What was missing when the form opened: a field does not vanish while the athlete is still typing in it.
  const [ask] = useState(() => new Set(me.completeness.progress.remaining.map((r) => r.key)));
  const home = splitE164(p.phone).country.name;
  const [f, setF] = useState({
    firstName: p.firstName ?? '',
    lastName: p.lastName ?? '',
    dob: isoToDmy(p.dateOfBirth),
    gender: p.gender ?? getQuiz()?.gender ?? '',
    nationality: p.nationality ?? (home === 'India' ? 'Indian' : ''),
    email: p.email ?? '',
    addressLine: p.addressLine ?? '',
    city: p.city ?? '',
    state: p.state ?? '',
    zipCode: p.zipCode ?? '',
    country: p.addressLine || !COUNTRIES.some((c) => c.name === home) ? p.country : home,
    guardianName: p.guardianName ?? '',
    guardianRelation: p.guardianRelation ?? '',
    guardianPhone: p.guardianPhone ?? '',
    primarySport: p.sports?.primarySport ?? getQuiz()?.sport ?? '',
    schoolName: p.academics.find((a) => a.level === 'HIGH_SCHOOL')?.institutionName ?? '',
    refName: '',
    refDesignation: 'COACH',
    refOrganization: '',
    refPhone: '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const dobIso = dmyToIso(f.dob);
  const age = ageFromIso(dobIso);
  const guardian = ask.has('guardian') || (ask.has('dateOfBirth') && age !== null && age < 18);
  const inIndia = f.country === 'India';
  const docs = Object.fromEntries(p.documents.map((d) => [d.type, d]));

  const save = async (submit: boolean) => {
    setError(null);
    if (ask.has('dateOfBirth') && f.dob && !dobIso) return setError('Please check your date of birth (DD/MM/YYYY).');
    const t = Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v.trim()])) as typeof f;
    const reference = { name: t.refName, designation: t.refDesignation, organization: t.refOrganization, phone: t.refPhone };
    const body = compact({
      ...(ask.has('name') ? { firstName: t.firstName, lastName: t.lastName } : {}),
      ...(ask.has('dateOfBirth') ? { dateOfBirth: dobIso } : {}),
      ...(ask.has('gender') ? { gender: t.gender } : {}),
      ...(ask.has('nationality') ? { nationality: t.nationality } : {}),
      ...(ask.has('email') ? { email: t.email } : {}),
      ...(ask.has('address') ? { addressLine: t.addressLine, city: t.city, state: t.state, zipCode: t.zipCode, country: t.country } : {}),
      ...(guardian ? { guardianName: t.guardianName, guardianRelation: t.guardianRelation, guardianPhone: t.guardianPhone } : {}),
      ...(ask.has('sport') ? { primarySport: t.primarySport } : {}),
      ...(ask.has('school') ? { schoolName: t.schoolName } : {}),
      ...(ask.has('reference') && reference.name && reference.organization && reference.phone ? { reference } : {}),
    });
    setBusy(true);
    try {
      const r = await api<MeResponse>('/athletes/me/quick', { method: 'PUT', body });
      if (!submit) {
        toast('Saved. You can come back any time.');
        return router.back();
      }
      if (!r.completeness.canSubmit) {
        return setError(`Saved. Still needed: ${r.completeness.progress.remaining.map((x) => x.label).join(', ') || 'please check your details'}.`);
      }
      await api<MeResponse>('/athletes/me/submit', { method: 'POST', body: {} });
      toast('Profile submitted. You can now apply for scholarships.');
      router.back();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const attach = async (type: string, documentId: string) => {
    await api('/athletes/me/documents', { method: 'PUT', body: { documents: [{ type, documentId }] } });
    await refresh();
  };
  const on = (...keys: string[]) => keys.some((k) => ask.has(k));

  return (
    <StepScreen title="Short form" locked={locked} error={error} saving={busy} onSave={() => void save(true)} saveLabel="Submit my profile">
      {on('name', 'dateOfBirth', 'gender', 'nationality', 'email') ? (
        <Section title="About you">
          {ask.has('name') ? (
            <>
              <TextField label="First name" required value={f.firstName} onChangeText={set('firstName')} autoCapitalize="words" textContentType="givenName" maxLength={60} />
              <TextField label="Last name" required value={f.lastName} onChangeText={set('lastName')} autoCapitalize="words" textContentType="familyName" maxLength={60} />
            </>
          ) : null}
          {ask.has('dateOfBirth') ? (
            <TextField label="Date of birth" required value={f.dob} onChangeText={(v) => set('dob')(maskDmy(v))} placeholder="DD/MM/YYYY" keyboardType="number-pad" maxLength={10} hint={age !== null ? `Age ${age}` : 'For example 14/05/2006'} />
          ) : null}
          {ask.has('gender') ? <SelectField label="Gender" required value={f.gender} options={GENDERS} onChange={set('gender')} /> : null}
          {ask.has('email') ? <TextField label="Email address" required value={f.email} onChangeText={set('email')} keyboardType="email-address" autoCapitalize="none" autoComplete="email" /> : null}
          {ask.has('nationality') ? <TextField label="Nationality" required value={f.nationality} onChangeText={set('nationality')} maxLength={60} /> : null}
        </Section>
      ) : null}

      {ask.has('address') ? (
        <Section title="Address">
          <TextField label="Current address" required value={f.addressLine} onChangeText={set('addressLine')} multiline autoComplete="street-address" maxLength={250} />
          <SelectField label="Country" required value={f.country} options={COUNTRY_OPTIONS} onChange={(v) => setF((x) => ({ ...x, country: v, state: '', zipCode: '' }))} />
          <TextField label="City" required value={f.city} onChangeText={set('city')} autoCapitalize="words" maxLength={80} />
          {inIndia ? (
            <SelectField label="State" required value={f.state} options={INDIAN_STATES} onChange={set('state')} placeholder="Select state" />
          ) : (
            <TextField label="State, province or region (if any)" value={f.state} onChangeText={set('state')} autoCapitalize="words" maxLength={80} />
          )}
          <TextField label={inIndia ? 'PIN code' : 'Postal code (if any)'} required={inIndia} value={f.zipCode} onChangeText={set('zipCode')} keyboardType={inIndia ? 'number-pad' : 'default'} maxLength={10} />
        </Section>
      ) : null}

      {on('sport', 'school') ? (
        <Section title="Sport and school">
          {ask.has('sport') ? <SelectField label="Your main sport" required value={f.primarySport} options={SPORTS} onChange={set('primarySport')} placeholder="Select sport" /> : null}
          {ask.has('school') ? <TextField label="School where you did (or are doing) 10th" required value={f.schoolName} onChangeText={set('schoolName')} maxLength={200} /> : null}
        </Section>
      ) : null}

      {guardian ? (
        <Section title="Parent or guardian" note="The athlete is under 18, so a parent or guardian must be named. They sign the agreements too.">
          <TextField label="Name" required value={f.guardianName} onChangeText={set('guardianName')} autoCapitalize="words" maxLength={120} />
          <TextField label="Mobile number" required value={f.guardianPhone} onChangeText={set('guardianPhone')} keyboardType="phone-pad" />
          <TextField label="Relationship" value={f.guardianRelation} onChangeText={set('guardianRelation')} placeholder="Father / Mother / Guardian" maxLength={40} />
        </Section>
      ) : null}

      {ask.has('reference') ? (
        <Section title="One person who knows you as an athlete">
          <TextField label="Name" required value={f.refName} onChangeText={set('refName')} autoCapitalize="words" maxLength={120} />
          <SelectField label="They are my" required value={f.refDesignation} options={DESIGNATIONS} onChange={set('refDesignation')} />
          <TextField label="School, club or academy" required value={f.refOrganization} onChangeText={set('refOrganization')} maxLength={160} />
          <TextField label="Their mobile number" required value={f.refPhone} onChangeText={set('refPhone')} keyboardType="phone-pad" />
        </Section>
      ) : null}

      {on('PROFILE_PHOTO', ...DOCS.map(([t]) => t)) ? (
        <Section title="Uploads">
          {ask.has('PROFILE_PHOTO') ? (
            <FileRow label="Your photo (passport size)" subType="PROFILE_PHOTO" required photoOnly documentId={docs.PROFILE_PHOTO?.documentId} status={docs.PROFILE_PHOTO?.verificationStatus} disabled={locked} onUploaded={(id) => attach('PROFILE_PHOTO', id)} />
          ) : null}
          {DOCS.filter(([t]) => ask.has(t)).map(([t, label]) => (
            <FileRow key={t} label={label} subType={t} required documentId={docs[t]?.documentId} status={docs[t]?.verificationStatus} disabled={locked} onUploaded={(id) => attach(t, id)} />
          ))}
        </Section>
      ) : null}

      {!locked ? (
        <View style={{ gap: space.md }}>
          {ask.size === 0 ? <Notice tone="green" title="Everything is filled in">Press submit to send your profile to our team. It is locked while they check it.</Notice> : null}
          {ask.size > 0 ? <Button title="Save and finish later" variant="secondary" onPress={() => void save(false)} disabled={busy} /> : null}
        </View>
      ) : null}
    </StepScreen>
  );
}
