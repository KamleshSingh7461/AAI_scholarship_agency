import { useState } from 'react';
import { CURRENT_CLASSES, LEVEL_OPTIONS } from '@aci/contracts';
import { View } from 'react-native';
import { api } from '@/lib/api';
import { getQuiz } from '@/lib/quiz';
import type { MeResponse } from '@/lib/types';
import { FileRow } from '@/profile/file-row';
import { ageFromIso, compact, dmyToIso, isoToDmy, maskDmy, SPORTS } from '@/profile/options';
import { Section, SelectField, TextField } from '@/ui/form';
import { space } from '@/ui/theme';

const LEVELS = LEVEL_OPTIONS.map((x) => ({ value: x.value, label: x.label }));
const CLASSES = CURRENT_CLASSES.map((x) => ({ value: x.value, label: x.label }));

/**
 * The short form before applying: only what is still missing, as the server reports it (`completeness.apply`).
 * ID documents and a reference come after applying.
 */
export function useApplyBasics(me: MeResponse, onSaved: (r: MeResponse) => void) {
  const p = me.profile;
  // Snapshot what was missing when opened so a field does not disappear mid-typing.
  const [ask] = useState(() => new Set(me.completeness.apply.remaining.map((r) => r.key)));
  const [f, setF] = useState({
    firstName: p.firstName ?? '',
    lastName: p.lastName ?? '',
    dob: isoToDmy(p.dateOfBirth),
    primarySport: p.sports?.primarySport ?? getQuiz()?.sport ?? '',
    rankingLevel: p.sports?.rankingLevel ?? '',
    currentClass: p.currentClass ?? '',
    city: p.city ?? '',
    guardianName: p.guardianName ?? '',
    guardianRelation: p.guardianRelation ?? '',
    guardianPhone: p.guardianPhone ?? '',
  });
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const dobIso = dmyToIso(f.dob);
  const age = ageFromIso(dobIso);
  const minor = age !== null && age < 18;
  const askGuardian = minor && (ask.has('guardian') || ask.has('dateOfBirth'));

  /** Saves the missing basics and throws a readable message if anything required is still incomplete. */
  const save = async () => {
    if (ask.has('dateOfBirth') && f.dob && !dobIso) {
      throw new Error('Please check your date of birth (DD/MM/YYYY).');
    }
    const t = Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v.trim()])) as typeof f;
    if (!ask.size && !askGuardian) return;
    const body = compact({
      ...(ask.has('name') ? { firstName: t.firstName, lastName: t.lastName } : {}),
      ...(ask.has('dateOfBirth') ? { dateOfBirth: dobIso } : {}),
      ...(ask.has('city') ? { city: t.city } : {}),
      ...(ask.has('sport') ? { primarySport: t.primarySport } : {}),
      ...(ask.has('level') ? { rankingLevel: t.rankingLevel } : {}),
      ...(ask.has('class') ? { currentClass: t.currentClass } : {}),
      ...(askGuardian ? { guardianName: t.guardianName, guardianRelation: t.guardianRelation, guardianPhone: t.guardianPhone } : {}),
    });
    const r = await api<MeResponse>('/athletes/me/quick', { method: 'PUT', body });
    onSaved(r);
    if (!r.completeness.apply.ready) {
      throw new Error(`Still needed: ${r.completeness.apply.remaining.map((x) => x.label.toLowerCase()).join(', ')}`);
    }
  };

  const photo = p.documents.find((d) => d.type === 'PROFILE_PHOTO')?.documentId ?? p.profilePhotoDocumentId;
  const hasPhoto = !ask.has('PROFILE_PHOTO') || !!photo;

  const attachPhoto = async (documentId: string) => {
    const r = await api<MeResponse>('/athletes/me/documents', { method: 'PUT', body: { documents: [{ type: 'PROFILE_PHOTO', documentId }] } });
    onSaved(r);
  };

  const showAbout = ask.has('name') || ask.has('dateOfBirth') || ask.has('city') || ask.has('PROFILE_PHOTO');
  const showSport = ask.has('sport') || ask.has('level') || ask.has('class');

  const fields = !ask.size && !askGuardian ? null : (
    <View style={{ gap: space.lg }}>
      {showAbout ? (
        <Section title="About you">
          {ask.has('name') ? (
            <>
              <TextField label="First name" required value={f.firstName} onChangeText={set('firstName')} autoCapitalize="words" textContentType="givenName" maxLength={60} />
              <TextField label="Last name" required value={f.lastName} onChangeText={set('lastName')} autoCapitalize="words" textContentType="familyName" maxLength={60} />
            </>
          ) : null}
          {ask.has('dateOfBirth') ? (
            <TextField
              label="Date of birth"
              required
              value={f.dob}
              onChangeText={(v) => set('dob')(maskDmy(v))}
              placeholder="DD/MM/YYYY"
              keyboardType="number-pad"
              maxLength={10}
              hint={age !== null && age >= 0 ? `Age ${age}` : 'For example 14/05/2006'}
              error={f.dob.length === 10 && !dobIso ? 'That is not a real date' : null}
            />
          ) : null}
          {ask.has('city') ? <TextField label="City or town" required value={f.city} onChangeText={set('city')} autoCapitalize="words" maxLength={80} /> : null}
          {ask.has('PROFILE_PHOTO') ? (
            <FileRow label="Your photo" subType="PROFILE_PHOTO" required photoOnly documentId={photo} onUploaded={attachPhoto} />
          ) : null}
        </Section>
      ) : null}

      {showSport ? (
        <Section title="Sport and studies">
          {ask.has('sport') ? <SelectField label="Your main sport" required value={f.primarySport} options={SPORTS} onChange={set('primarySport')} placeholder="Select sport" /> : null}
          {ask.has('level') ? <SelectField label="Highest level you have played" required value={f.rankingLevel} options={LEVELS} onChange={set('rankingLevel')} placeholder="Select level" /> : null}
          {ask.has('class') ? <SelectField label="What are you studying now?" required value={f.currentClass} options={CLASSES} onChange={set('currentClass')} placeholder="Select class" /> : null}
        </Section>
      ) : null}

      {askGuardian ? (
        <Section title="Parent or guardian" note="You are under 18, so a parent or guardian must agree to this application. Please fill this in together.">
          <TextField label="Parent or guardian's name" required value={f.guardianName} onChangeText={set('guardianName')} autoCapitalize="words" maxLength={120} />
          <TextField label="Their mobile number" required value={f.guardianPhone} onChangeText={set('guardianPhone')} keyboardType="phone-pad" />
          <TextField label="Relationship" value={f.guardianRelation} onChangeText={set('guardianRelation')} placeholder="Father / Mother / Guardian" maxLength={40} />
        </Section>
      ) : null}
    </View>
  );

  return {
    fields,
    save,
    minor: p.dateOfBirth && !ask.has('dateOfBirth') ? me.completeness.isMinor : minor,
    guardianName: f.guardianName.trim(),
    hasPhoto,
  };
}
