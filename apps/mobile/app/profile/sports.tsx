import { useRouter } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { canonicalSport } from '@aci/contracts';
import { api } from '@/lib/api';
import type { AthleteProfile, MeResponse } from '@/lib/types';
import { FileRow } from '@/profile/file-row';
import { AGE_GROUPS, compact, FITNESS_LEVELS, RANKING_LEVELS, SPORTS } from '@/profile/options';
import { StepScreen } from '@/profile/step-screen';
import { getQuiz } from '@/lib/quiz';
import { useMe } from '@/profile/use-me';
import { ErrorState, Loader } from '@/ui/components';
import { Section, SelectField, SwitchRow, TextField } from '@/ui/form';
import { space } from '@/ui/theme';
import { useToast } from '@/ui/toast';

const str = (v: unknown) => (v === null || v === undefined ? '' : String(v));

/** Numeric fields, with the same bounds as the API (services/athlete-service/src/dto.ts). */
const NUMBERS: Record<
  'yearsOfTraining' | 'heightCm' | 'weightKg' | 'wingspanCm' | 'chestCm' | 'waistCm' | 'bodyFatPct' | 'medalsGold' | 'medalsSilver' | 'medalsBronze',
  { label: string; min: number; max: number; int?: boolean }
> = {
  yearsOfTraining: { label: 'Years of training', min: 0, max: 40, int: true },
  heightCm: { label: 'Height (cm)', min: 50, max: 260 },
  weightKg: { label: 'Weight (kg)', min: 15, max: 250 },
  wingspanCm: { label: 'Wingspan (cm)', min: 50, max: 300 },
  chestCm: { label: 'Chest (cm)', min: 30, max: 200 },
  waistCm: { label: 'Waist (cm)', min: 30, max: 200 },
  bodyFatPct: { label: 'Body fat %', min: 1, max: 70 },
  medalsGold: { label: 'Gold medals', min: 0, max: 999, int: true },
  medalsSilver: { label: 'Silver medals', min: 0, max: 999, int: true },
  medalsBronze: { label: 'Bronze medals', min: 0, max: 999, int: true },
};
type NumKey = keyof typeof NUMBERS;

export default function SportsScreen() {
  const me = useMe();
  if (!me.data) return me.error ? <ErrorState message={me.error.message} onRetry={me.reload} /> : <Loader />;
  return <SportsForm profile={me.data.profile} locked={me.locked} />;
}

function SportsForm({ profile, locked }: { profile: AthleteProfile; locked: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const s = profile.sports;
  const [f, setF] = useState({
    // Older profiles may hold e.g. "Swimming": show it as the shared catalogue name.
    primarySport: s?.primarySport ? canonicalSport(s.primarySport) : (getQuiz()?.sport ?? ''), // new athletes: the sport from the start quiz
    currentClub: str(s?.currentClub),
    coachName: str(s?.coachName),
    coachContact: str(s?.coachContact),
    fitnessLevel: str(s?.fitnessLevel),
    rankingLevel: str(s?.rankingLevel),
    rankingValue: str(s?.rankingValue),
    ageGroup: str(s?.ageGroup),
    bestPerformance: str(s?.bestPerformance),
    internationalDetails: str(s?.internationalDetails),
    injuryDetails: str(s?.injuryDetails),
    recoveryStatus: str(s?.recoveryStatus),
  });
  const [n, setN] = useState<Record<NumKey, string>>(
    Object.fromEntries(Object.keys(NUMBERS).map((k) => [k, str(s?.[k as NumKey] ?? (k.startsWith('medals') ? 0 : ''))])) as Record<NumKey, string>,
  );
  const [intl, setIntl] = useState(!!s?.internationalParticipation);
  const [injured, setInjured] = useState(!!s?.previousInjuries);
  const [docs, setDocs] = useState({
    medicalClearanceDocumentId: s?.medicalClearanceDocumentId ?? null,
    sportsIdDocumentId: s?.sportsIdDocumentId ?? null,
    coachCertificationDocumentId: s?.coachCertificationDocumentId ?? null,
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const setNum = (k: NumKey) => (v: string) => setN((x) => ({ ...x, [k]: v.replace(NUMBERS[k].int ? /\D/g : /[^\d.]/g, '') }));

  const save = async () => {
    setError(null);
    if (!f.primarySport) return setError('Please choose your primary sport.');
    if (injured && !f.injuryDetails.trim()) return setError('Please describe your previous injuries.');
    const nums: Partial<Record<NumKey, number>> = {};
    for (const k of Object.keys(NUMBERS) as NumKey[]) {
      if (n[k] === '') continue;
      const v = Number(n[k]);
      const b = NUMBERS[k];
      if (!Number.isFinite(v) || v < b.min || v > b.max) return setError(`${b.label} should be between ${b.min} and ${b.max}.`);
      nums[k] = v;
    }
    setSaving(true);
    try {
      await api<MeResponse>('/athletes/me/sports', {
        method: 'PUT',
        body: compact({
          ...f,
          ...nums,
          ...docs,
          internationalParticipation: intl,
          internationalDetails: intl ? f.internationalDetails : '',
          previousInjuries: injured,
          injuryDetails: injured ? f.injuryDetails : '',
          recoveryStatus: injured ? f.recoveryStatus : '',
        }),
      });
      // These uploads also count as step-4 documents, like on the web.
      const links = [
        docs.sportsIdDocumentId && { type: 'SPORTS_ID', documentId: docs.sportsIdDocumentId },
        docs.medicalClearanceDocumentId && { type: 'MEDICAL_CLEARANCE', documentId: docs.medicalClearanceDocumentId },
        docs.coachCertificationDocumentId && { type: 'COACH_CERTIFICATION', documentId: docs.coachCertificationDocumentId },
      ].filter(Boolean);
      if (links.length) await api('/athletes/me/documents', { method: 'PUT', body: { documents: links } });
      toast('Sports metrics saved');
      router.back();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const num = (k: NumKey, placeholder?: string) => (
    <TextField label={NUMBERS[k].label} value={n[k]} onChangeText={setNum(k)} disabled={locked} keyboardType={NUMBERS[k].int ? 'number-pad' : 'decimal-pad'} placeholder={placeholder} />
  );
  const pair = (a: ReactNode, b: ReactNode) => (
    <View style={{ flexDirection: 'row', gap: space.md }}>
      <View style={{ flex: 1 }}>{a}</View>
      <View style={{ flex: 1 }}>{b}</View>
    </View>
  );

  return (
    <StepScreen title="Sports metrics" locked={locked} error={error} saving={saving} onSave={save} saveLabel="Save sports metrics">
      <Section title="Primary sport">
        <SelectField label="Primary sport" required value={f.primarySport} options={SPORTS.some((o) => o.value === f.primarySport) || !f.primarySport ? SPORTS : [...SPORTS, { value: f.primarySport, label: f.primarySport }]} onChange={set('primarySport')} disabled={locked} placeholder="Select sport" />
        <TextField label="Current club / academy" value={f.currentClub} onChangeText={set('currentClub')} disabled={locked} />
        {num('yearsOfTraining')}
        <TextField label="Coach name" value={f.coachName} onChangeText={set('coachName')} disabled={locked} autoCapitalize="words" />
        <TextField label="Coach contact" value={f.coachContact} onChangeText={set('coachContact')} disabled={locked} keyboardType="phone-pad" />
      </Section>

      <Section title="Physical metrics">
        {pair(num('heightCm'), num('weightKg'))}
        {pair(num('wingspanCm'), num('chestCm'))}
        {pair(num('waistCm'), num('bodyFatPct', 'Optional'))}
        <SelectField label="Fitness level" value={f.fitnessLevel} options={FITNESS_LEVELS} onChange={set('fitnessLevel')} disabled={locked} />
      </Section>

      <Section title="Competition and ranking">
        {pair(
          <SelectField label="Ranking level" value={f.rankingLevel} options={RANKING_LEVELS} onChange={set('rankingLevel')} disabled={locked} />,
          <TextField label="Ranking" value={f.rankingValue} onChangeText={set('rankingValue')} disabled={locked} placeholder="e.g. 3" />,
        )}
        <SelectField label="Age group" value={f.ageGroup} options={AGE_GROUPS} onChange={set('ageGroup')} disabled={locked} />
        <TextField label="Best performance" value={f.bestPerformance} onChangeText={set('bestPerformance')} disabled={locked} placeholder="e.g. 400m in 49.8s" />
        <View style={{ flexDirection: 'row', gap: space.sm }}>
          <View style={{ flex: 1 }}>{num('medalsGold')}</View>
          <View style={{ flex: 1 }}>{num('medalsSilver')}</View>
          <View style={{ flex: 1 }}>{num('medalsBronze')}</View>
        </View>
        <SwitchRow label="I have competed internationally" value={intl} onChange={setIntl} disabled={locked} />
        {intl ? <TextField label="International participation details" value={f.internationalDetails} onChangeText={set('internationalDetails')} disabled={locked} multiline /> : null}
      </Section>

      <Section title="Injury and medical">
        <SwitchRow label="I have had previous injuries" value={injured} onChange={setInjured} disabled={locked} />
        {injured ? (
          <>
            <TextField label="Injury details" required value={f.injuryDetails} onChangeText={set('injuryDetails')} disabled={locked} multiline />
            <TextField label="Recovery status" value={f.recoveryStatus} onChangeText={set('recoveryStatus')} disabled={locked} placeholder="Fully recovered / under rehab" />
          </>
        ) : null}
        <FileRow label="Medical clearance (if required)" subType="MEDICAL_CLEARANCE" documentId={docs.medicalClearanceDocumentId} disabled={locked} onUploaded={(id) => setDocs((d) => ({ ...d, medicalClearanceDocumentId: id }))} />
      </Section>

      <Section title="Verification" note="Uploads here are saved when you tap Save.">
        <FileRow label="Sports ID / association ID" subType="SPORTS_ID" documentId={docs.sportsIdDocumentId} disabled={locked} onUploaded={(id) => setDocs((d) => ({ ...d, sportsIdDocumentId: id }))} />
        <FileRow label="Coach certification" subType="COACH_CERTIFICATION" documentId={docs.coachCertificationDocumentId} disabled={locked} onUploaded={(id) => setDocs((d) => ({ ...d, coachCertificationDocumentId: id }))} />
      </Section>
    </StepScreen>
  );
}
