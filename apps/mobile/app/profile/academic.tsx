import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { api } from '@/lib/api';
import type { AcademicRecord, AthleteProfile, MeResponse } from '@/lib/types';
import { FileRow } from '@/profile/file-row';
import { compact, SCORE_TYPES, STREAMS } from '@/profile/options';
import { StepScreen } from '@/profile/step-screen';
import { useMe } from '@/profile/use-me';
import { ErrorState, Loader } from '@/ui/components';
import { Section, SelectField, SwitchRow, TextField } from '@/ui/form';
import { space } from '@/ui/theme';
import { useToast } from '@/ui/toast';

type Level = AcademicRecord['level'];
type Draft = Omit<AcademicRecord, 'yearOfPassing'> & { yearOfPassing: string };

const empty = (level: Level): Draft => ({ level, institutionName: '', boardOrUniversity: '', stream: '', degree: '', major: '', yearOfPassing: '', scoreType: 'PERCENTAGE', scoreValue: '', certificateDocumentId: null });
/** Copies only the fields the API accepts: the stored row also has id, profileId and timestamps, which it rejects. */
const toDraft = (r: AcademicRecord): Draft => ({
  level: r.level,
  institutionName: r.institutionName ?? '',
  boardOrUniversity: r.boardOrUniversity ?? '',
  stream: r.stream ?? '',
  degree: r.degree ?? '',
  major: r.major ?? '',
  yearOfPassing: r.yearOfPassing ? String(r.yearOfPassing) : '',
  isExpectedYear: r.isExpectedYear ?? undefined,
  scoreType: r.scoreType ?? 'PERCENTAGE',
  scoreValue: r.scoreValue ?? '',
  certificateDocumentId: r.certificateDocumentId ?? null,
});

const TITLES: Record<Level, string> = { HIGH_SCHOOL: 'High school (10th)', INTERMEDIATE: 'Intermediate (12th / Diploma)', GRADUATION: 'Graduation' };
const CERT: Record<Level, string> = { HIGH_SCHOOL: 'MARKSHEET_10', INTERMEDIATE: 'MARKSHEET_12', GRADUATION: 'GRADUATION_CERTIFICATE' };

export default function AcademicScreen() {
  const me = useMe();
  if (!me.data) return me.error ? <ErrorState message={me.error.message} onRetry={me.reload} /> : <Loader />;
  return <AcademicForm profile={me.data.profile} locked={me.locked} />;
}

function AcademicForm({ profile, locked }: { profile: AthleteProfile; locked: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const by = Object.fromEntries(profile.academics.map((a) => [a.level, a])) as Partial<Record<Level, AcademicRecord>>;
  const [rec, setRec] = useState<Record<Level, Draft>>({
    HIGH_SCHOOL: by.HIGH_SCHOOL ? toDraft(by.HIGH_SCHOOL) : empty('HIGH_SCHOOL'),
    INTERMEDIATE: by.INTERMEDIATE ? toDraft(by.INTERMEDIATE) : empty('INTERMEDIATE'),
    GRADUATION: by.GRADUATION ? toDraft(by.GRADUATION) : empty('GRADUATION'),
  });
  const [include, setInclude] = useState({ INTERMEDIATE: !!by.INTERMEDIATE, GRADUATION: !!by.GRADUATION });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const upd = (level: Level, k: keyof Draft) => (v: string | null) => setRec((r) => ({ ...r, [level]: { ...r[level], [k]: v } }));
  const levels = (['HIGH_SCHOOL', 'INTERMEDIATE', 'GRADUATION'] as const).filter((l) => l === 'HIGH_SCHOOL' || include[l]);

  const save = async () => {
    setError(null);
    const noName = levels.filter((l) => !rec[l].institutionName.trim());
    if (noName.length) {
      setError(`Please enter the school / college name for ${noName.map((l) => TITLES[l]).join(', ')}.`);
      return;
    }
    const badYear = levels.find((l) => rec[l].yearOfPassing && !/^(19[89]\d|20[0-3]\d|2040)$/.test(rec[l].yearOfPassing));
    if (badYear) {
      setError(`Year of passing for ${TITLES[badYear]} should be a year like 2024.`);
      return;
    }
    setSaving(true);
    try {
      const records = levels.map((l) => {
        const r = rec[l];
        return compact({ ...r, yearOfPassing: r.yearOfPassing ? Number(r.yearOfPassing) : undefined });
      });
      await api<MeResponse>('/athletes/me/academic', { method: 'PUT', body: { records } });
      toast('Academic info saved');
      router.back();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const block = (level: Level) => {
    const r = rec[level];
    return (
      <Section key={level} title={TITLES[level]}>
        <TextField
          label={level === 'HIGH_SCHOOL' ? 'School name' : level === 'INTERMEDIATE' ? 'College / school name' : 'College / university name'}
          required
          value={r.institutionName}
          onChangeText={upd(level, 'institutionName')}
          disabled={locked}
          autoCapitalize="words"
        />
        <TextField
          label={level === 'GRADUATION' ? 'University' : 'Board'}
          value={r.boardOrUniversity ?? ''}
          onChangeText={upd(level, 'boardOrUniversity')}
          disabled={locked}
          hint={level === 'HIGH_SCHOOL' ? 'CBSE / ICSE / State Board' : undefined}
        />
        {level === 'INTERMEDIATE' ? <SelectField label="Stream" value={r.stream ?? ''} options={STREAMS} onChange={upd(level, 'stream')} disabled={locked} /> : null}
        {level === 'GRADUATION' ? (
          <>
            <TextField label="Degree" value={r.degree ?? ''} onChangeText={upd(level, 'degree')} disabled={locked} hint="B.A / B.Sc / B.Com / etc." />
            <TextField label="Major / specialisation" value={r.major ?? ''} onChangeText={upd(level, 'major')} disabled={locked} />
          </>
        ) : null}
        <TextField
          label={level === 'GRADUATION' ? 'Year of passing / expected year' : 'Year of passing'}
          value={r.yearOfPassing}
          onChangeText={(v) => upd(level, 'yearOfPassing')(v.replace(/\D/g, '').slice(0, 4))}
          disabled={locked}
          keyboardType="number-pad"
          maxLength={4}
          placeholder="2024"
        />
        <View style={{ flexDirection: 'row', gap: space.md }}>
          <View style={{ flex: 1 }}>
            <SelectField label="Result type" value={r.scoreType ?? 'PERCENTAGE'} options={SCORE_TYPES} onChange={upd(level, 'scoreType')} disabled={locked} />
          </View>
          <View style={{ flex: 1 }}>
            <TextField label="Result" value={r.scoreValue ?? ''} onChangeText={upd(level, 'scoreValue')} disabled={locked} placeholder="e.g. 82" maxLength={20} />
          </View>
        </View>
        <FileRow
          label={level === 'GRADUATION' ? 'Certificate / bonafide (optional)' : 'Marksheet (optional)'}
          subType={CERT[level]}
          documentId={r.certificateDocumentId}
          disabled={locked}
          onUploaded={(id) => upd(level, 'certificateDocumentId')(id)}
        />
      </Section>
    );
  };

  return (
    <StepScreen title="Academic info" locked={locked} error={error} saving={saving} onSave={save} saveLabel="Save academic info">
      {block('HIGH_SCHOOL')}
      <SwitchRow label="I have done / am doing Intermediate (12th / Diploma)" value={include.INTERMEDIATE} onChange={(v) => setInclude((x) => ({ ...x, INTERMEDIATE: v }))} disabled={locked} />
      {include.INTERMEDIATE ? block('INTERMEDIATE') : null}
      <SwitchRow label="I am doing / have done Graduation" value={include.GRADUATION} onChange={(v) => setInclude((x) => ({ ...x, GRADUATION: v }))} disabled={locked} />
      {include.GRADUATION ? block('GRADUATION') : null}
    </StepScreen>
  );
}
