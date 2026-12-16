import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Text } from '@/ui/text';
import { api } from '@/lib/api';
import type { AthleteProfile, MeResponse } from '@/lib/types';
import { FileRow } from '@/profile/file-row';
import { ageFromIso, compact, dmyToIso, GENDERS, INDIAN_STATES, isoToDmy, maskDmy } from '@/profile/options';
import { StepScreen } from '@/profile/step-screen';
import { useMe } from '@/profile/use-me';
import { ErrorState, Loader, Notice } from '@/ui/components';
import { Section, SelectField, TextField } from '@/ui/form';
import { COUNTRY_OPTIONS } from '@/ui/country-code';
import { splitE164 } from '@aci/contracts';
import { colors } from '@/ui/theme';
import { useToast } from '@/ui/toast';
import { getQuiz } from '@/lib/quiz';

export default function PersonalScreen() {
  const me = useMe();
  if (!me.data) return me.error ? <ErrorState message={me.error.message} onRetry={me.reload} /> : <Loader />;
  return <PersonalForm profile={me.data.profile} locked={me.locked} />;
}

function PersonalForm({ profile, locked }: { profile: AthleteProfile; locked: boolean }) {
  const router = useRouter();
  const toast = useToast();
  // Saved country, or for a new profile the country of the verified mobile number.
  const home = splitE164(profile.phone).country.name;
  const [f, setF] = useState({
    country: profile.addressLine ? profile.country : home,
    firstName: profile.firstName ?? '',
    lastName: profile.lastName ?? '',
    dob: isoToDmy(profile.dateOfBirth),
    gender: profile.gender ?? getQuiz()?.gender ?? '', // new athletes: from the start quiz
    nationality: profile.nationality ?? (home === 'India' ? 'Indian' : ''),
    profilePhotoDocumentId: profile.profilePhotoDocumentId ?? '',
    email: profile.email ?? '',
    whatsappNumber: profile.whatsappNumber ?? profile.phone,
    addressLine: profile.addressLine ?? '',
    city: profile.city ?? '',
    state: profile.state ?? '',
    zipCode: profile.zipCode ?? '',
    guardianName: profile.guardianName ?? '',
    guardianRelation: profile.guardianRelation ?? '',
    guardianPhone: profile.guardianPhone ?? '',
    guardianEmail: profile.guardianEmail ?? '',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const dobIso = dmyToIso(f.dob);
  const age = ageFromIso(dobIso);
  const minor = age !== null && age < 18;
  const inIndia = f.country === 'India';
  const verified = profile.identity?.status === 'VERIFIED';
  const dobVerified = verified && !!profile.identity?.verifiedDateOfBirth;
  const photo = profile.documents.find((d) => d.type === 'PROFILE_PHOTO');

  const save = async () => {
    setError(null);
    const need: [string, string][] = [
      ['First name', f.firstName],
      ...(verified ? [] : ([['Last name', f.lastName]] as [string, string][])),
      ['Gender', f.gender],
      ['Nationality', f.nationality],
      ['Email', f.email],
      ['Address', f.addressLine],
      ['City', f.city],
      ...(inIndia ? ([['State', f.state], ['PIN code', f.zipCode]] as [string, string][]) : []),
    ];
    const missing = need.filter(([, v]) => !v.trim()).map(([k]) => k);
    if (!dobIso) missing.unshift('Date of birth (DD/MM/YYYY)');
    if (minor && !f.guardianName.trim()) missing.push('Guardian name');
    if (minor && !f.guardianPhone.trim()) missing.push('Guardian mobile');
    if (missing.length) {
      setError(`Please fill in: ${missing.join(', ')}.`);
      return;
    }
    setSaving(true);
    try {
      const { dob, ...rest } = f;
      await api<MeResponse>('/athletes/me/personal', { method: 'PUT', body: compact({ ...rest, dateOfBirth: dobIso }) });
      toast('Personal info saved');
      router.back();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <StepScreen title="Personal info" locked={locked} error={error} saving={saving} onSave={save} saveLabel="Save personal info">
      {verified ? <Notice tone="green" title="Aadhaar verified">{dobVerified ? 'Your name, date of birth and gender cannot be changed here.' : 'Your name and gender cannot be changed here.'}</Notice> : null}
      <Section title="Basic details">
        <TextField label="First name" required value={f.firstName} onChangeText={set('firstName')} disabled={locked || verified} autoCapitalize="words" textContentType="givenName" />
        <TextField label="Last name" required={!verified} value={f.lastName} onChangeText={set('lastName')} disabled={locked || verified} autoCapitalize="words" textContentType="familyName" />
        <TextField
          label="Date of birth"
          required
          value={f.dob}
          onChangeText={(v) => set('dob')(maskDmy(v))}
          disabled={locked || dobVerified}
          placeholder="DD/MM/YYYY"
          keyboardType="number-pad"
          maxLength={10}
          hint={age !== null ? `Age ${age}` : 'For example 14/05/2006'}
          error={f.dob.length === 10 && !dobIso ? 'That is not a real date' : null}
        />
        <SelectField label="Gender" required value={f.gender} options={GENDERS} onChange={set('gender')} disabled={locked || (verified && !!profile.gender)} />
        <TextField label="Nationality" required value={f.nationality} onChangeText={set('nationality')} disabled={locked} />
        <FileRow
          label="Profile photo (passport size)"
          subType="PROFILE_PHOTO"
          required
          photoOnly
          documentId={f.profilePhotoDocumentId || null}
          status={photo?.documentId === f.profilePhotoDocumentId ? photo?.verificationStatus : undefined}
          remarks={photo?.remarks}
          disabled={locked}
          onUploaded={async (id) => {
            setF((x) => ({ ...x, profilePhotoDocumentId: id }));
            // The photo is also one of the mandatory documents in step 4.
            await api('/athletes/me/documents', { method: 'PUT', body: { documents: [{ type: 'PROFILE_PHOTO', documentId: id }] } });
          }}
        />
      </Section>

      <Section title="Contact information">
        <View style={{ gap: 4 }}>
          <Text style={{ fontSize: 14, fontWeight: '600', color: colors.slate700 }}>Mobile number</Text>
          <Text style={{ fontSize: 16, fontWeight: '700', color: colors.ink }}>
            {profile.phone} <Text style={{ fontSize: 12, color: colors.accent700 }}>· verified by code</Text>
          </Text>
        </View>
        <TextField label="WhatsApp number" value={f.whatsappNumber} onChangeText={set('whatsappNumber')} disabled={locked} keyboardType="phone-pad" hint="Where we send reminders and renewal notices" />
        <TextField label="Email address" required value={f.email} onChangeText={set('email')} disabled={locked} keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
        <TextField label="Current address" required value={f.addressLine} onChangeText={set('addressLine')} disabled={locked} multiline autoComplete="street-address" />
        <SelectField label="Country" required value={f.country} options={COUNTRY_OPTIONS} onChange={(v) => setF((x) => ({ ...x, country: v, state: '', zipCode: '' }))} disabled={locked} />
        <TextField label="City" required value={f.city} onChangeText={set('city')} disabled={locked} autoCapitalize="words" />
        {inIndia ? (
          <SelectField label="State" required value={f.state} options={INDIAN_STATES} onChange={set('state')} disabled={locked} placeholder="Select state" />
        ) : (
          <TextField label="State, province or region (if any)" value={f.state} onChangeText={set('state')} disabled={locked} autoCapitalize="words" />
        )}
        <TextField label={inIndia ? 'PIN code' : 'Postal code (if any)'} required={inIndia} value={f.zipCode} onChangeText={set('zipCode')} disabled={locked} keyboardType={inIndia ? 'number-pad' : 'default'} maxLength={10} autoComplete="postal-code" />
      </Section>

      {minor || f.guardianName ? (
        <Section title="Parent / guardian">
          {minor ? <Notice tone="blue" title="You are under 18">A parent or guardian must be named here. They will co-sign your agreements with you.</Notice> : null}
          <TextField label="Guardian name" required={minor} value={f.guardianName} onChangeText={set('guardianName')} disabled={locked} autoCapitalize="words" />
          <TextField label="Relationship" value={f.guardianRelation} onChangeText={set('guardianRelation')} disabled={locked} placeholder="Father / Mother / Guardian" />
          <TextField label="Guardian mobile" required={minor} value={f.guardianPhone} onChangeText={set('guardianPhone')} disabled={locked} keyboardType="phone-pad" />
          <TextField label="Guardian email" value={f.guardianEmail} onChangeText={set('guardianEmail')} disabled={locked} keyboardType="email-address" autoCapitalize="none" />
        </Section>
      ) : null}
    </StepScreen>
  );
}
