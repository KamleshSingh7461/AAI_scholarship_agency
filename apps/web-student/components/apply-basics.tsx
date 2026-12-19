'use client';
import { useState } from 'react';
import { ATHLETE_SPORT_OPTIONS, CURRENT_CLASSES, LEVEL_OPTIONS } from '@aci/contracts';
import { apiPut } from '@aci/web-shared';
import { getQuizAnswers } from '@aci/web-shared/tracking';
import { Field, Input, Select } from '@aci/web-shared/ui';
import { FileUpload } from '@/components/file-upload';
import { ageFrom } from '@/components/onboarding/steps';
import type { MeResponse } from '@/lib/types';

/**
 * The short form before applying: only what is still missing, as the server reports it (completeness.apply).
 * ID documents and a reference come after applying.
 */
export function useApplyBasics(me: MeResponse, onSaved: (r: MeResponse) => void) {
  const p = me.profile;
  // What was missing when the form opened: a field does not vanish while the athlete is still typing in it.
  const [ask] = useState(() => new Set(me.completeness.apply.remaining.map((r) => r.key)));
  const [f, setF] = useState({
    firstName: p.firstName ?? '',
    lastName: p.lastName ?? '',
    dateOfBirth: p.dateOfBirth?.slice(0, 10) ?? '',
    primarySport: p.sports?.primarySport ?? getQuizAnswers()?.sport ?? '',
    rankingLevel: p.sports?.rankingLevel ?? '',
    currentClass: p.currentClass ?? '',
    city: p.city ?? '',
    guardianName: p.guardianName ?? '',
    guardianRelation: p.guardianRelation ?? '',
    guardianPhone: p.guardianPhone ?? '',
  });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));
  const age = ageFrom(f.dateOfBirth);
  const minor = age !== null && age < 18;
  const askGuardian = minor && (ask.has('guardian') || ask.has('dateOfBirth'));

  /** Saves the answers. Throws with a message to show when something is still missing. */
  const save = async () => {
    const pick = (keys: (keyof typeof f)[]) => Object.fromEntries(keys.map((k) => [k, f[k].trim()]).filter(([, v]) => v !== ''));
    if (!ask.size && !askGuardian) return;
    const r = await apiPut<MeResponse>('/athletes/me/quick', {
      ...(ask.has('name') ? pick(['firstName', 'lastName']) : {}),
      ...(ask.has('dateOfBirth') ? pick(['dateOfBirth']) : {}),
      ...(ask.has('sport') ? pick(['primarySport']) : {}),
      ...(ask.has('level') ? pick(['rankingLevel']) : {}),
      ...(ask.has('class') ? pick(['currentClass']) : {}),
      ...(ask.has('city') ? pick(['city']) : {}),
      ...(askGuardian ? pick(['guardianName', 'guardianRelation', 'guardianPhone']) : {}),
    });
    onSaved(r);
    if (!r.completeness.apply.ready) throw new Error(`Still needed: ${r.completeness.apply.remaining.map((x) => x.label.toLowerCase()).join(', ')}`);
  };

  const photo = p.documents.find((d) => d.type === 'PROFILE_PHOTO')?.documentId ?? p.profilePhotoDocumentId;
  const fields = !ask.size ? null : (
    <div className="grid gap-5 sm:grid-cols-2">
      {ask.has('name') && (
        <>
          <Field label="First name" required><Input aria-label="First name" value={f.firstName} onChange={set('firstName')} required maxLength={60} autoComplete="given-name" /></Field>
          <Field label="Last name" required><Input aria-label="Last name" value={f.lastName} onChange={set('lastName')} required maxLength={60} autoComplete="family-name" /></Field>
        </>
      )}
      {ask.has('dateOfBirth') && (
        <Field label="Date of birth" required hint={age !== null && age >= 0 ? `Age ${age}` : undefined}>
          <Input aria-label="Date of birth" type="date" value={f.dateOfBirth} onChange={set('dateOfBirth')} required max={new Date().toISOString().slice(0, 10)} />
        </Field>
      )}
      {ask.has('city') && <Field label="City or town" required><Input aria-label="City or town" value={f.city} onChange={set('city')} required minLength={2} maxLength={80} autoComplete="address-level2" /></Field>}
      {ask.has('sport') && (
        <Field label="Your main sport" required>
          <Select aria-label="Your main sport" value={f.primarySport} onChange={set('primarySport')} required>
            <option value="">Select sport</option>
            {ATHLETE_SPORT_OPTIONS.map((x) => <option key={x}>{x}</option>)}
          </Select>
        </Field>
      )}
      {ask.has('level') && (
        <Field label="Highest level you have played" required>
          <Select aria-label="Highest level you have played" value={f.rankingLevel} onChange={set('rankingLevel')} required>
            <option value="">Select level</option>
            {LEVEL_OPTIONS.map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}
          </Select>
        </Field>
      )}
      {ask.has('class') && (
        <Field label="What are you studying now?" required>
          <Select aria-label="What are you studying now?" value={f.currentClass} onChange={set('currentClass')} required>
            <option value="">Select class</option>
            {CURRENT_CLASSES.map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}
          </Select>
        </Field>
      )}
      {ask.has('PROFILE_PHOTO') && (
        <div className="sm:col-span-2">
          <FileUpload
            label="Your photo"
            subType="PROFILE_PHOTO"
            required
            documentId={photo}
            onUploaded={async (id) => onSaved(await apiPut<MeResponse>('/athletes/me/documents', { documents: [{ type: 'PROFILE_PHOTO', documentId: id }] }))}
            hint="A clear, recent photo of your face"
          />
        </div>
      )}
      {askGuardian && (
        <fieldset className="grid gap-5 border-t border-dashed border-ink/20 pt-5 sm:col-span-2 sm:grid-cols-2">
          <legend className="sr-only">Parent or guardian</legend>
          <p className="text-sm text-slate-600 sm:col-span-2">You are under 18, so a parent or guardian must agree to this application. Please fill this in together.</p>
          <Field label="Parent or guardian's name" required><Input aria-label="Parent or guardian's name" value={f.guardianName} onChange={set('guardianName')} required minLength={2} maxLength={120} /></Field>
          <Field label="Their mobile number" required><Input aria-label="Their mobile number" value={f.guardianPhone} onChange={set('guardianPhone')} required type="tel" /></Field>
        </fieldset>
      )}
    </div>
  );
  return { fields, save, minor: p.dateOfBirth && !ask.has('dateOfBirth') ? me.completeness.isMinor : minor, guardianName: f.guardianName.trim(), hasPhoto: !ask.has('PROFILE_PHOTO') || !!photo };
}
