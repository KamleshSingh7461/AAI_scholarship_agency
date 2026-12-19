'use client';
import { useState, type FormEvent } from 'react';
import { ATHLETE_SPORT_OPTIONS, COUNTRIES, splitE164 } from '@aci/contracts';
import { apiPost, apiPut } from '@aci/web-shared';
import { getQuizAnswers } from '@aci/web-shared/tracking';
import { Alert, Button, Card, Field, Input, Select, useToast } from '@aci/web-shared/ui';
import { FileUpload } from '@/components/file-upload';
import type { MeResponse } from '@/lib/types';
import { ageFrom, INDIAN_STATES, Section } from './steps';

const DOCS: [string, string][] = [
  ['GOVT_ID', 'Government ID (Aadhaar, passport or PAN)'],
  ['DOB_PROOF', 'Date of birth proof (birth or 10th certificate)'],
  ['ADDRESS_PROOF', 'Address proof (Aadhaar or utility bill)'],
];

/**
 * The short registration form: only what is still missing. The server decides what that is (completeness.progress),
 * so a filled profile, an Aadhaar-verified one and a new one all use this same form.
 */
export function QuickForm({ me, onSaved, onSubmitted }: { me: MeResponse; onSaved: (r: MeResponse) => void; onSubmitted: (r: MeResponse) => void }) {
  const toast = useToast();
  const p = me.profile;
  // What was missing when the form opened: a field does not vanish while the athlete is still typing in it.
  const [ask] = useState(() => new Set(me.completeness.progress.remaining.map((r) => r.key)));
  const home = splitE164(p.phone).country.name;
  const [f, setF] = useState({
    firstName: p.firstName ?? '',
    lastName: p.lastName ?? '',
    dateOfBirth: p.dateOfBirth?.slice(0, 10) ?? '',
    gender: p.gender ?? getQuizAnswers()?.gender ?? '',
    nationality: p.nationality ?? (home === 'India' ? 'Indian' : ''),
    email: p.email ?? '',
    addressLine: p.addressLine ?? '',
    city: p.city ?? '',
    state: p.state ?? '',
    zipCode: p.zipCode ?? '',
    country: p.addressLine ? p.country : home,
    guardianName: p.guardianName ?? '',
    guardianRelation: p.guardianRelation ?? '',
    guardianPhone: p.guardianPhone ?? '',
    primarySport: p.sports?.primarySport ?? getQuizAnswers()?.sport ?? '',
    schoolName: p.academics.find((a) => a.level === 'HIGH_SCHOOL')?.institutionName ?? '',
    refName: '',
    refDesignation: 'COACH',
    refOrganization: '',
    refPhone: '',
  });
  const [busy, setBusy] = useState<'save' | 'submit' | null>(null);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));
  const age = ageFrom(f.dateOfBirth);
  const minor = age !== null && age < 18;
  const guardian = ask.has('guardian') || (ask.has('dateOfBirth') && minor);
  const inIndia = f.country === 'India';
  const docs = Object.fromEntries(p.documents.map((d) => [d.type, d]));
  const about = ['name', 'dateOfBirth', 'gender', 'nationality', 'email'].some((k) => ask.has(k));

  const save = async (then: 'save' | 'submit') => {
    const pick = (keys: (keyof typeof f)[]) => Object.fromEntries(keys.map((k) => [k, f[k].trim()]).filter(([, v]) => v !== ''));
    const ref = { name: f.refName.trim(), designation: f.refDesignation, organization: f.refOrganization.trim(), phone: f.refPhone.trim() };
    const body = {
      ...(ask.has('name') ? pick(['firstName', 'lastName']) : {}),
      ...(ask.has('dateOfBirth') ? pick(['dateOfBirth']) : {}),
      ...(ask.has('gender') ? pick(['gender']) : {}),
      ...(ask.has('nationality') ? pick(['nationality']) : {}),
      ...(ask.has('email') ? pick(['email']) : {}),
      ...(ask.has('address') ? pick(['addressLine', 'city', 'state', 'zipCode', 'country']) : {}),
      ...(guardian ? pick(['guardianName', 'guardianRelation', 'guardianPhone']) : {}),
      ...(ask.has('sport') ? pick(['primarySport']) : {}),
      ...(ask.has('school') ? pick(['schoolName']) : {}),
      ...(ask.has('reference') && ref.name && ref.organization && ref.phone ? { reference: ref } : {}),
    };
    setBusy(then);
    try {
      let r = await apiPut<MeResponse>('/athletes/me/quick', body);
      onSaved(r);
      if (then === 'save') return void toast.success('Saved. You can come back any time.');
      if (!r.completeness.canSubmit) {
        const left = r.completeness.progress.remaining.map((x) => x.label).join(', ');
        return void toast.error(`Saved. Still needed: ${left || 'please check your details'}`);
      }
      r = await apiPost<MeResponse>('/athletes/me/submit');
      onSubmitted(r);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
    }
  };
  const attach = async (type: string, documentId: string) => onSaved(await apiPut<MeResponse>('/athletes/me/documents', { documents: [{ type, documentId }] }));

  return (
    <Card title={ask.size ? 'Just these left' : 'Ready to submit'} subtitle="Your answers are saved when you press a button below. Uploads are saved at once.">
      <form
        className="space-y-8"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          void save('submit');
        }}
      >
        {about && (
          <Section title="About you">
            <div className="grid gap-4 sm:grid-cols-2">
              {ask.has('name') && (
                <>
                  <Field label="First name" required><Input value={f.firstName} onChange={set('firstName')} required maxLength={60} autoComplete="given-name" /></Field>
                  <Field label="Last name" required><Input value={f.lastName} onChange={set('lastName')} required maxLength={60} autoComplete="family-name" /></Field>
                </>
              )}
              {ask.has('dateOfBirth') && (
                <Field label="Date of birth" required hint={age !== null ? `Age ${age}` : undefined}>
                  <Input type="date" value={f.dateOfBirth} onChange={set('dateOfBirth')} required max={new Date().toISOString().slice(0, 10)} />
                </Field>
              )}
              {ask.has('gender') && (
                <Field label="Gender" required>
                  <Select value={f.gender} onChange={set('gender')} required>
                    <option value="">Select</option>
                    <option value="MALE">Male</option>
                    <option value="FEMALE">Female</option>
                    <option value="OTHER">Other</option>
                    <option value="PREFER_NOT_TO_SAY">Prefer not to say</option>
                  </Select>
                </Field>
              )}
              {ask.has('email') && <Field label="Email address" required><Input type="email" value={f.email} onChange={set('email')} required autoComplete="email" /></Field>}
              {ask.has('nationality') && <Field label="Nationality" required><Input value={f.nationality} onChange={set('nationality')} required maxLength={60} /></Field>}
            </div>
          </Section>
        )}

        {ask.has('address') && (
          <Section title="Address">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Current address" required className="sm:col-span-2"><Input value={f.addressLine} onChange={set('addressLine')} required maxLength={250} autoComplete="street-address" /></Field>
              <Field label="City" required><Input value={f.city} onChange={set('city')} required maxLength={80} /></Field>
              {inIndia ? (
                <Field label="State" required>
                  <Select value={f.state} onChange={set('state')} required>
                    <option value="">Select state</option>
                    {INDIAN_STATES.map((s) => <option key={s}>{s}</option>)}
                  </Select>
                </Field>
              ) : (
                <Field label="State, province or region (if any)"><Input value={f.state} onChange={set('state')} maxLength={80} /></Field>
              )}
              <Field label={inIndia ? 'PIN code' : 'Postal code (if any)'} required={inIndia}><Input value={f.zipCode} onChange={set('zipCode')} required={inIndia} maxLength={10} inputMode={inIndia ? 'numeric' : 'text'} /></Field>
              <Field label="Country" required>
                <Select value={f.country} onChange={(e) => setF((x) => ({ ...x, country: e.target.value, state: '', zipCode: '' }))} required>
                  <option>India</option>
                  {COUNTRIES.filter((c) => c.iso !== 'IN').map((c) => <option key={c.iso}>{c.name}</option>)}
                </Select>
              </Field>
            </div>
          </Section>
        )}

        {(ask.has('sport') || ask.has('school')) && (
          <Section title="Sport and school">
            <div className="grid gap-4 sm:grid-cols-2">
              {ask.has('sport') && (
                <Field label="Your main sport" required>
                  <Select value={f.primarySport} onChange={set('primarySport')} required>
                    <option value="">Select sport</option>
                    {ATHLETE_SPORT_OPTIONS.map((x) => <option key={x}>{x}</option>)}
                  </Select>
                </Field>
              )}
              {ask.has('school') && <Field label="School where you did (or are doing) 10th" required><Input value={f.schoolName} onChange={set('schoolName')} required maxLength={200} /></Field>}
            </div>
          </Section>
        )}

        {guardian && (
          <Section title="Parent or guardian">
            <Alert tone="info">The athlete is under 18, so a parent or guardian must be named. They sign the agreements too.</Alert>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Name" required><Input value={f.guardianName} onChange={set('guardianName')} required maxLength={120} /></Field>
              <Field label="Mobile number" required><Input value={f.guardianPhone} onChange={set('guardianPhone')} required type="tel" /></Field>
              <Field label="Relationship"><Input value={f.guardianRelation} onChange={set('guardianRelation')} placeholder="Father / Mother / Guardian" maxLength={40} /></Field>
            </div>
          </Section>
        )}

        {ask.has('reference') && (
          <Section title="One person who knows you as an athlete">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Name" required><Input value={f.refName} onChange={set('refName')} required maxLength={120} /></Field>
              <Field label="They are my" required>
                <Select value={f.refDesignation} onChange={set('refDesignation')}>
                  <option value="COACH">Coach</option>
                  <option value="TRAINER">Trainer</option>
                  <option value="TEACHER">Teacher</option>
                  <option value="SPORTS_OFFICIAL">Sports official</option>
                  <option value="OTHER">Other</option>
                </Select>
              </Field>
              <Field label="School, club or academy" required><Input value={f.refOrganization} onChange={set('refOrganization')} required maxLength={160} /></Field>
              <Field label="Their mobile number" required><Input value={f.refPhone} onChange={set('refPhone')} required type="tel" /></Field>
            </div>
          </Section>
        )}

        {(ask.has('PROFILE_PHOTO') || DOCS.some(([t]) => ask.has(t))) && (
          <Section title="Uploads">
            <div className="space-y-2">
              {ask.has('PROFILE_PHOTO') && (
                <FileUpload label="Your photo (passport size)" subType="PROFILE_PHOTO" required documentId={docs.PROFILE_PHOTO?.documentId} onUploaded={(id) => attach('PROFILE_PHOTO', id)} hint="A clear, recent photo, JPG or PNG" />
              )}
              {DOCS.filter(([t]) => ask.has(t)).map(([t, label]) => (
                <FileUpload key={t} label={label} subType={t} required documentId={docs[t]?.documentId} onUploaded={(id) => attach(t, id)} />
              ))}
            </div>
          </Section>
        )}

        <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-100 pt-5">
          {ask.size > 0 && (
            <Button type="button" variant="secondary" size="lg" loading={busy === 'save'} disabled={!!busy} onClick={() => void save('save')}>
              Save and finish later
            </Button>
          )}
          <Button type="submit" size="lg" loading={busy === 'submit'} disabled={!!busy}>
            Submit my profile <span className="arrow">→</span>
          </Button>
        </div>
        <p className="text-right text-xs text-slate-500">After you submit, the profile is locked while our team checks it, and you can start applying.</p>
      </form>
    </Card>
  );
}
