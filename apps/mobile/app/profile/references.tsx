import { useRouter } from 'expo-router';
import { useState } from 'react';
import { api } from '@/lib/api';
import type { AthleteProfile, MeResponse, Reference } from '@/lib/types';
import { compact, DESIGNATIONS } from '@/profile/options';
import { StepScreen } from '@/profile/step-screen';
import { useMe } from '@/profile/use-me';
import { ErrorState, Loader } from '@/ui/components';
import { Section, SelectField, TextField } from '@/ui/form';
import { useToast } from '@/ui/toast';

const empty = (position: number): Reference => ({ position, name: '', designation: 'COACH', organization: '', relationship: '', phone: '', email: '' });

/** Copies only the fields the API accepts: the stored row also has id, profileId and timestamps, which it rejects. */
const fromStored = (position: number, r?: Reference): Reference =>
  r
    ? {
        position,
        name: r.name ?? '',
        designation: r.designation ?? 'COACH',
        organization: r.organization ?? '',
        relationship: r.relationship ?? '',
        phone: r.phone ?? '',
        email: r.email ?? '',
        certificationDocumentId: r.certificationDocumentId ?? null,
      }
    : empty(position);

export default function ReferencesScreen() {
  const me = useMe();
  if (!me.data) return me.error ? <ErrorState message={me.error.message} onRetry={me.reload} /> : <Loader />;
  return <ReferencesForm profile={me.data.profile} locked={me.locked} />;
}

function ReferencesForm({ profile, locked }: { profile: AthleteProfile; locked: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const by = Object.fromEntries(profile.references.map((r) => [r.position, r]));
  const [r1, setR1] = useState<Reference>(fromStored(1, by[1]));
  const [r2, setR2] = useState<Reference>(fromStored(2, by[2]));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setError(null);
    const missing = (r: Reference) => [!r.name.trim() && 'name', !r.organization.trim() && 'organisation', !r.phone.trim() && 'contact number'].filter(Boolean);
    const m1 = missing(r1);
    if (m1.length) return setError(`Reference 1 needs a ${m1.join(', ')}.`);
    const m2 = r2.name.trim() ? missing(r2) : [];
    if (m2.length) return setError(`Reference 2 needs a ${m2.join(', ')} (or leave its name empty to skip it).`);
    setSaving(true);
    try {
      const references = [compact(r1), ...(r2.name.trim() ? [compact(r2)] : [])];
      await api<MeResponse>('/athletes/me/references', { method: 'PUT', body: { references } });
      toast('References saved');
      router.back();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const form = (r: Reference, set: (r: Reference) => void, required: boolean) => (
    <>
      <TextField label="Name" required={required} value={r.name} onChangeText={(v) => set({ ...r, name: v })} disabled={locked} autoCapitalize="words" />
      <SelectField label="Designation / role" required={required} value={r.designation} options={DESIGNATIONS} onChange={(v) => set({ ...r, designation: v })} disabled={locked} />
      <TextField label="Organisation / academy / institution" required={required} value={r.organization} onChangeText={(v) => set({ ...r, organization: v })} disabled={locked} />
      <TextField label="Relationship with you" value={r.relationship ?? ''} onChangeText={(v) => set({ ...r, relationship: v })} disabled={locked} placeholder="e.g. My coach since 2021" />
      <TextField label="Contact number" required={required} value={r.phone} onChangeText={(v) => set({ ...r, phone: v })} disabled={locked} keyboardType="phone-pad" />
      <TextField label="Email address" value={r.email ?? ''} onChangeText={(v) => set({ ...r, email: v })} disabled={locked} keyboardType="email-address" autoCapitalize="none" />
    </>
  );

  return (
    <StepScreen title="References" locked={locked} error={error} saving={saving} onSave={save} saveLabel="Save references">
      <Section title="Reference 1">{form(r1, setR1, true)}</Section>
      <Section title="Reference 2 (optional, recommended)">{form(r2, setR2, false)}</Section>
    </StepScreen>
  );
}
