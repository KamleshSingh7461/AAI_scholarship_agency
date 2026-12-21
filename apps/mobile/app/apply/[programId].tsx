import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Display, Text } from '@/ui/text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ConsentSheet } from '@/apply/consent';
import { useAuth } from '@/auth/auth-context';
import { api, ApiError } from '@/lib/api';
import { money } from '@/lib/format';
import { openSite } from '@/lib/links';
import type { Application, CatalogProgram, ConsentTerms, MeResponse, Page } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { Button, Card, ErrorState, Loader, Notice, Row } from '@/ui/components';
import { Checkbox, SelectField, TextField } from '@/ui/form';
import { colors, space } from '@/ui/theme';
import { haptic } from '@/ui/toast';

const CLOSED = ['REJECTED', 'UNIVERSITY_REJECTED', 'WITHDRAWN', 'EXPIRED'];
const pctOf = (bps: number) => `${(bps / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}%`;

/**
 * Apply to one programme. Same rules as the athlete portal: profile submitted or verified, programme open, no live
 * application for it already, admin-fee consent accepted (by a parent/guardian for under-18s).
 */
export default function ApplyScreen() {
  const { programId } = useLocalSearchParams<{ programId: string }>();
  const router = useRouter();
  const { status } = useAuth();
  const authed = status === 'authenticated';
  const program = useApi<CatalogProgram>(programId ? `/catalog/programs/${encodeURIComponent(programId)}` : null);
  const me = useApi<MeResponse>(authed ? '/athletes/me' : null);
  const mine = useApi<Page<Application>>(authed ? '/applications/mine' : null, { pageSize: 50 });
  useFocusEffect(
    useCallback(() => {
      if (!authed) return;
      void me.refresh();
      void mine.refresh();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [authed]),
  );
  const profileReady = !!me.data?.completeness.apply.ready;
  const p = program.data;
  const terms = useApi<ConsentTerms>(profileReady && p?.isOpen ? '/applications/mine/consent' : null, { programId });

  if (status === 'loading' || program.loading || (authed && (me.loading || mine.loading))) return <Loader />;
  if (!p) return <ErrorState message={program.error?.message ?? 'Scholarship not found.'} onRetry={program.reload} />;
  const loadError = authed ? (me.error ?? mine.error) : null;
  if (loadError) return <ErrorState message={loadError.message} onRetry={() => (me.reload(), mine.reload())} />;

  const existing = mine.data?.items.find((a) => a.programId === p.id && !CLOSED.includes(a.status));
  let blocker: { title: string; body: string; action?: { label: string; go: () => void } } | null = null;
  if (!authed) blocker = { title: 'Log in to apply', body: 'Use your mobile number. It is free to apply.', action: { label: 'Log in with mobile number', go: () => router.push({ pathname: '/login', params: { next: `/apply/${p.id}` } }) } };
  else if (existing)
    blocker = {
      title: 'You have already applied',
      body: `Application ${existing.applicationNo} is in progress.`,
      action: { label: 'View your application', go: () => router.replace({ pathname: '/application/[id]', params: { id: existing.id } }) },
    };
  else if (!p.isOpen) blocker = { title: 'Applications are closed', body: 'This scholarship is not taking applications right now.' };
  else if (!profileReady)
    blocker = {
      ...(me.data?.profile.status === 'REJECTED'
        ? { title: 'Your profile was not approved', body: me.data.profile.reviewRemarks ?? 'Contact support for details.' }
        : {
            title: 'One short form first',
            body: 'A few details about you, then you can apply. ID documents come later.',
            action: { label: 'Continue', go: () => router.push({ pathname: '/basics', params: { next: `/apply/${p.id}` } }) },
          }),
    };

  return (
    <>
      <Stack.Screen options={{ title: 'Apply' }} />
      {blocker ? (
        <ScrollView contentContainerStyle={st.wrap}>
          <Summary p={p} />
          <Notice tone={blocker.title.startsWith('You have') ? 'blue' : 'amber'} title={blocker.title} action={blocker.action ? <Button title={blocker.action.label} onPress={blocker.action.go} /> : undefined}>
            {blocker.body}
          </Notice>
        </ScrollView>
      ) : terms.error && !terms.data ? (
        <ErrorState message={`We could not load the fee terms. ${terms.error.message}`} onRetry={terms.reload} />
      ) : !terms.data ? (
        <Loader label="Loading the fee terms…" />
      ) : (
        <ApplyForm p={p} terms={terms.data} reloadTerms={terms.reload} />
      )}
    </>
  );
}

function Summary({ p }: { p: CatalogProgram }) {
  return (
    <Card>
      <Text style={st.uni}>{p.university.name}</Text>
      <Display size={28} style={{ marginTop: 6 }}>{p.name}</Display>
      <Text style={st.muted}>
        {p.durationYears}-year award · intake {p.academicYear} · {money(p.benefitsInr.totalValue)} in total
      </Text>
    </Card>
  );
}

function ApplyForm({ p, terms, reloadTerms }: { p: CatalogProgram; terms: ConsentTerms; reloadTerms: () => void }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [statement, setStatement] = useState('');
  const [course, setCourse] = useState('');
  const [guardian, setGuardian] = useState(terms.guardianName ?? '');
  const [feeAgree, setFeeAgree] = useState(false);
  const [infoAgree, setInfoAgree] = useState(false);
  const [showTerms, setShowTerms] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pct = pctOf(terms.feeBps);
  const guardianOk = !terms.requiresGuardian || guardian.trim().length >= 2;
  const courseOk = !p.courses.length || !!course;
  const ready = feeAgree && infoAgree && guardianOk && courseOk;
  const appFee = p.fee.totalInr;

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const app = await api<Application>('/applications/mine', {
        method: 'POST',
        body: {
          programId: p.id,
          statement: statement.trim() || undefined,
          preferredCourse: course.trim() || undefined,
          consent: { version: terms.version, accepted: true, guardianName: terms.requiresGuardian ? guardian.trim() : undefined },
        },
      });
      haptic('success');
      router.replace({ pathname: '/application/[id]', params: { id: app.id, fresh: '1' } });
    } catch (e) {
      const ae = e as ApiError;
      if (ae.code === 'CONSENT_OUTDATED') {
        // The terms changed while the form was open: show the new ones and ask again.
        setFeeAgree(false);
        reloadTerms();
      }
      haptic('error');
      setError(Array.isArray(ae.body?.problems) ? ae.body.problems.join(' · ') : ae.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}>
      <ScrollView contentContainerStyle={st.wrap} keyboardShouldPersistTaps="handled">
        <Summary p={p} />

        <Card title="Your application">
          <View style={{ gap: space.md }}>
            {p.courses.length ? (
              <SelectField label="Course" value={course} options={p.courses.map((c) => ({ value: c, label: c }))} onChange={setCourse} />
            ) : (
              <TextField label="Preferred course" value={course} onChangeText={setCourse} maxLength={200} />
            )}
            <TextField
              label="Why should you get this scholarship? (optional)"
              value={statement}
              onChangeText={setStatement}
              multiline
              maxLength={4000}
              placeholder="Your achievements, goals, circumstances…"
            />
          </View>
        </Card>

        <Card title="What you pay">
          <Row label="To apply" value={appFee > 0 ? money(appFee) : 'Free'} />
          <Row label="If you are awarded" value={`${pct} of total value + GST`} />
          <Row label="For this scholarship" value={`about ${money(terms.estimatedFee, terms.currency)}`} />
          <Text style={st.note}>
            The admin fee is paid once, only after the university approves you, and is calculated on the value actually awarded.
            {appFee > 0 ? ` The application fee of ${money(appFee)} is paid in the app right after you apply.` : ''}
          </Text>
        </Card>

        <Card title="Good to know">
          {[
            'No scholarship, no fee.',
            'We present your profile to the university, but selection is never guaranteed.',
            'Your scholarship starts once the fee is paid and both agreements are signed.',
            'Full refund if the scholarship does not start, for example if the university withdraws it.',
          ].map((t) => (
            <Text key={t} style={st.bullet}>
              • {t}
            </Text>
          ))}
          <View style={st.linkRow}>
            <Pressable onPress={() => setShowTerms(true)} hitSlop={6} accessibilityRole="button">
              <Text style={st.link}>Read the full consent terms</Text>
            </Pressable>
            <Pressable onPress={() => openSite('/refund-policy')} hitSlop={6} accessibilityRole="link">
              <Text style={st.link}>Refund policy</Text>
            </Pressable>
          </View>
        </Card>

        <Card title="Declarations">
          <View style={{ gap: space.lg }}>
            {terms.requiresGuardian ? (
              <TextField
                label="Parent / guardian full name"
                required
                value={guardian}
                onChangeText={setGuardian}
                maxLength={120}
                autoCapitalize="words"
                hint="You are under 18, so a parent or guardian must give this consent."
              />
            ) : null}
            <Checkbox checked={feeAgree} onChange={setFeeAgree}>
              <Text style={st.checkText}>
                {terms.requiresGuardian ? 'As the parent/guardian, I agree' : 'I agree'} to the{' '}
                <Text style={st.inlineLink} onPress={() => setShowTerms(true)}>
                  admin fee consent terms
                </Text>
                , including the {pct} fee on any scholarship awarded.
              </Text>
            </Checkbox>
            <Checkbox checked={infoAgree} onChange={setInfoAgree}>
              My profile information is true. I understand the university takes the final decision and the scholarship must be renewed every year.
            </Checkbox>
          </View>
        </Card>

        {error ? <Notice tone="red" title={error} /> : null}
      </ScrollView>
      <View style={[st.footer, { paddingBottom: insets.bottom + space.md }]}>
        <Button title="Submit application" onPress={submit} loading={busy} disabled={!ready} />
        {!ready ? (
          <Text style={st.hint}>{!guardianOk ? 'Enter the parent/guardian name and tick both declarations.' : 'Tick both declarations to submit.'}</Text>
        ) : null}
      </View>
      <ConsentSheet visible={showTerms} text={terms.text} version={terms.version} agreed={feeAgree} onAgree={() => (setFeeAgree(true), setShowTerms(false))} onClose={() => setShowTerms(false)} />
    </KeyboardAvoidingView>
  );
}

const st = StyleSheet.create({
  wrap: { padding: space.lg, gap: space.lg, paddingBottom: space.xxl },
  uni: { fontSize: 13, fontWeight: '700', color: colors.slate500 },
  name: { fontSize: 20, fontWeight: '800', color: colors.ink, marginTop: 4 },
  muted: { fontSize: 13, color: colors.slate500, marginTop: 4 },
  note: { fontSize: 13, lineHeight: 19, color: colors.slate500, marginTop: space.sm },
  bullet: { fontSize: 14, lineHeight: 21, color: colors.slate700, marginBottom: 4 },
  linkRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.lg, marginTop: space.sm },
  link: { fontSize: 14, fontWeight: '700', color: colors.brand700, textDecorationLine: 'underline' },
  checkText: { fontSize: 14, lineHeight: 20, color: colors.ink },
  inlineLink: { fontWeight: '700', textDecorationLine: 'underline' },
  footer: { paddingHorizontal: space.lg, paddingTop: space.md, backgroundColor: colors.white, borderTopWidth: 1, borderTopColor: colors.slate200, gap: 6 },
  hint: { fontSize: 12, color: colors.slate500, textAlign: 'center' },
});
