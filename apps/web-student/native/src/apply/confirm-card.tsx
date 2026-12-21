// Written here first: copy it to apps/mobile/src/apply/confirm-card.tsx (with the app's own imports) before the next sync.
import { useState } from 'react';
import { Pressable, View } from '@/native-web/rn';
import { Text } from '@/native/src/ui/text';
import { ConsentSheet } from '@/native/src/apply/consent';
import { api, ApiError } from '@/native-web/overrides/api';
import { money } from '@/native/src/lib/format';
import type { Application, ConsentTerms } from '@/native/src/lib/types';
import { useApi } from '@/native/src/lib/use-api';
import { Button, Card, Loader, Notice, Row } from '@/native/src/ui/components';
import { Checkbox, SelectField, TextField } from '@/native/src/ui/form';
import { colors, space } from '@/native/src/ui/theme';
import { haptic, useToast } from '@/native/src/ui/toast';

type Terms = ConsentTerms & { courses: string[]; preferredCourse: string | null };
const pctOf = (bps: number) => `${(bps / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}%`;

/**
 * After "Apply here" our team made this application in a scholarship the university offers. The short form never asked
 * for a course or the admin fee terms, so the athlete gives both here before it goes to the university.
 */
export function ConfirmCard({ a, onDone }: { a: Application; onDone: () => void }) {
  const toast = useToast();
  const terms = useApi<Terms>(`/applications/mine/${encodeURIComponent(a.id)}/confirm`);
  const t = terms.data;
  const [course, setCourse] = useState<string | null>(null);
  const [guardianName, setGuardianName] = useState<string | null>(null);
  const [feeAgree, setFeeAgree] = useState(false);
  const [infoAgree, setInfoAgree] = useState(false);
  const [showTerms, setShowTerms] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!t) return terms.error ? <Notice tone="red" title="We could not load the fee terms">{terms.error.message}</Notice> : <Loader label="Loading the fee terms…" />;
  const chosen = course ?? (t.courses.length ? '' : (t.preferredCourse ?? ''));
  const guardian = guardianName ?? t.guardianName ?? '';
  const guardianOk = !t.requiresGuardian || guardian.trim().length >= 2;
  const ready = chosen.trim().length >= 2 && feeAgree && infoAgree && guardianOk;
  const pct = pctOf(t.feeBps);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await api(`/applications/mine/${a.id}/confirm`, {
        method: 'POST',
        body: { preferredCourse: chosen.trim(), consent: { version: t.version, accepted: true, guardianName: t.requiresGuardian ? guardian.trim() : undefined } },
      });
      haptic('success');
      toast('Thank you. Our team now sends your application to the university.');
      onDone();
    } catch (e) {
      const ae = e as ApiError;
      if (ae.code === 'CONSENT_OUTDATED') {
        setFeeAgree(false);
        terms.reload();
      }
      haptic('error');
      setError(ae.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card title="Confirm your application">
      <View style={{ gap: space.md }}>
        <Text style={{ fontSize: 14, lineHeight: 20, color: colors.slate700 }}>
          {a.universityName} offers you a place in this scholarship. Before our team sends your application, choose your course and accept the fee terms.
        </Text>
        {t.courses.length ? (
          <SelectField label="Course" required value={chosen} options={t.courses.map((c) => ({ value: c, label: c }))} onChange={setCourse} />
        ) : (
          <TextField label="Course you want" required value={chosen} onChangeText={setCourse} maxLength={200} hint="For example B.P.Ed. or B.Com." />
        )}
        <View>
          <Row label="To apply" value="Free" />
          <Row label="If you are awarded" value={`${pct} of total value + GST`} />
          <Row label="For this scholarship" value={`about ${money(t.estimatedFee, t.currency)}`} last />
          <Text style={{ fontSize: 13, lineHeight: 19, color: colors.slate500, marginTop: space.sm }}>
            Paid once, only after the university approves you, on the value actually awarded. No scholarship, no fee.
          </Text>
          <Pressable onPress={() => setShowTerms(true)} hitSlop={6} accessibilityRole="button" style={{ marginTop: space.sm }}>
            <Text style={{ fontSize: 14, fontWeight: '700', color: colors.brand700, textDecorationLine: 'underline' }}>Read the full consent terms</Text>
          </Pressable>
        </View>
        {t.requiresGuardian ? (
          <TextField label="Parent / guardian full name" required value={guardian} onChangeText={setGuardianName} maxLength={120} autoCapitalize="words" hint="You are under 18, so a parent or guardian must give this consent." />
        ) : null}
        <Checkbox checked={feeAgree} onChange={setFeeAgree}>
          {`${t.requiresGuardian ? 'As the parent/guardian, I agree' : 'I agree'} to the admin fee consent terms, including the ${pct} fee on any scholarship awarded.`}
        </Checkbox>
        <Checkbox checked={infoAgree} onChange={setInfoAgree}>
          My profile information is true. I understand the university takes the final decision and the scholarship must be renewed every year.
        </Checkbox>
        {error ? <Notice tone="red" title={error} /> : null}
        <Button title="Confirm application" onPress={submit} loading={busy} disabled={!ready} />
      </View>
      <ConsentSheet visible={showTerms} text={t.text} version={t.version} agreed={feeAgree} onAgree={() => (setFeeAgree(true), setShowTerms(false))} onClose={() => setShowTerms(false)} />
    </Card>
  );
}
