import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { api } from '@/lib/api';
import { date } from '@/lib/format';
import type { RenewalYear } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { FileRow } from '@/profile/file-row';
import { compact } from '@/profile/options';
import { StepScreen } from '@/profile/step-screen';
import { ErrorState, Loader, Notice } from '@/ui/components';
import { Checkbox, Section, TextField } from '@/ui/form';
import { Display, Eyebrow } from '@/ui/text';
import { colors, space } from '@/ui/theme';
import { useToast } from '@/ui/toast';

/** Annual registration for one renewal year: enrolment + policy confirmation, current course and result, bonafide. */
export default function RenewalRegistrationScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useApi<RenewalYear[]>('/renewals/mine');
  if (q.loading && !q.data) return <Loader />;
  const year = q.data?.find((y) => y.id === id);
  if (!year) return <ErrorState message={q.error?.message ?? 'This renewal was not found.'} onRetry={q.reload} />;
  return <RegistrationForm year={year} />;
}

function RegistrationForm({ year }: { year: RenewalYear }) {
  const router = useRouter();
  const toast = useToast();
  const [f, setF] = useState({ currentCourse: '', currentSemester: '', academicScore: '', documentId: '' });
  const [enrolled, setEnrolled] = useState(false);
  const [policy, setPolicy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const done = !!year.registrationSubmittedAt;

  const submit = async () => {
    setError(null);
    if (!enrolled || !policy) return setError('Tick both confirmations to submit.');
    setSaving(true);
    try {
      await api(`/renewals/${year.id}/registration`, { method: 'POST', body: compact({ ...f, enrollmentConfirmed: true, policyAcknowledged: true }) });
      toast('Registration submitted. Now sign your renewal agreements.');
      router.replace('/renewals');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <StepScreen title={`Register for Year ${year.yearNumber}`} locked={false} error={error} saving={saving} onSave={done ? undefined : submit} saveLabel="Submit registration">
      <View style={{ gap: 6 }}>
        <Eyebrow color={colors.brand600}>{year.award?.universityName}</Eyebrow>
        <Display size={34}>{`Year ${year.yearNumber} · ${year.academicYear}`}</Display>
      </View>
      {done ? <Notice tone="green" title={`Registered on ${date(year.registrationSubmittedAt)}`}>Sign your renewal agreements to finish this year’s renewal.</Notice> : null}
      <Section title="Where you are now" note="Optional, but it helps the university process your renewal quickly.">
        <TextField label="Course" value={f.currentCourse} onChangeText={set('currentCourse')} placeholder="e.g. B.Tech" maxLength={200} disabled={done} />
        <View style={{ flexDirection: 'row', gap: space.md }}>
          <View style={{ flex: 1 }}>
            <TextField label="Semester / year" value={f.currentSemester} onChangeText={set('currentSemester')} placeholder="e.g. 3rd sem" maxLength={40} disabled={done} />
          </View>
          <View style={{ flex: 1 }}>
            <TextField label="Last result" value={f.academicScore} onChangeText={set('academicScore')} placeholder="e.g. 7.8 CGPA" maxLength={40} disabled={done} />
          </View>
        </View>
        <FileRow label="Bonafide certificate / latest marksheet" subType="RENEWAL_BONAFIDE" documentId={f.documentId || null} disabled={done} onUploaded={(docId) => set('documentId')(docId)} />
      </Section>
      <Section title="Confirm">
        <Checkbox checked={enrolled} onChange={setEnrolled} disabled={done}>
          I confirm I am enrolled at the university for this academic year.
        </Checkbox>
        <Checkbox checked={policy} onChange={setPolicy} disabled={done}>
          I will continue to comply with the university’s scholarship, academic and athletic policies.
        </Checkbox>
      </Section>
    </StepScreen>
  );
}
