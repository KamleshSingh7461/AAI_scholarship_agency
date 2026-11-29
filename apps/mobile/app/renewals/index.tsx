import { Ionicons } from '@expo/vector-icons';
import { Stack, useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { date, daysUntil, money } from '@/lib/format';
import type { Envelope, RenewalYear } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { Badge, Button, EmptyState, ErrorState, Loader, Notice } from '@/ui/components';
import { Reveal } from '@/ui/motion';
import { Display, Eyebrow, Text } from '@/ui/text';
import { colors, radius, shadow, space } from '@/ui/theme';

const ACTIONABLE = ['DUE', 'OVERDUE', 'SUSPENDED'];
const HOW: [string, string, string][] = [
  ['1', '30 days before', 'We remind you on WhatsApp and email'],
  ['2', 'Register', 'Confirm enrolment and the university policy'],
  ['3', 'Sign', 'Sign the renewal of both agreements'],
  ['!', 'If you don’t', 'Your scholarship is paused (suspended)'],
];

/**
 * Yearly renewals. A scholarship does not renew itself: every year after the first, the athlete registers and signs
 * both agreements again, or that year is not released.
 */
export default function RenewalsScreen() {
  const router = useRouter();
  const years = useApi<RenewalYear[]>('/renewals/mine');
  const envelopes = useApi<Envelope[]>('/esign/envelopes/mine');
  const first = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (first.current) {
        first.current = false;
        return;
      }
      void years.refresh();
      void envelopes.refresh();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []),
  );

  if (years.loading && !years.data) return <Loader label="Loading renewals" />;
  if (!years.data) return <ErrorState message={years.error?.message ?? 'Could not load your renewals.'} onRetry={years.reload} />;
  const envs = envelopes.data ?? [];

  return (
    <ScrollView
      contentContainerStyle={st.wrap}
      refreshControl={<RefreshControl refreshing={years.refreshing} onRefresh={() => (years.refresh(), envelopes.refresh())} tintColor={colors.brand600} />}
    >
      <Stack.Screen options={{ title: 'Yearly renewals' }} />
      <Text style={st.lead}>A scholarship does not renew itself. Each year you register and sign again to keep receiving it: no signature, no scholarship that year.</Text>

      <View style={st.how}>
        {HOW.map(([n, t, d], i) => (
          <View key={t} style={[st.howStep, i > 0 && st.howRule, n === '!' && { backgroundColor: 'rgba(18,17,16,0.35)' }]}>
            <Display size={30} color={colors.chalk} style={{ width: 26 }}>
              {n}
            </Display>
            <View style={{ flex: 1 }}>
              <Text style={st.howTitle}>{t}</Text>
              <Text style={st.howText}>{d}</Text>
            </View>
          </View>
        ))}
      </View>

      {years.data.length === 0 ? (
        <EmptyState title="No renewals yet" body="Once your scholarship is active, each year’s renewal appears here." />
      ) : (
        years.data.map((y, i) => {
          const actionable = ACTIONABLE.includes(y.status);
          const yearEnvs = envs.filter((e) => e.referenceId === y.id);
          const toSign = yearEnvs.filter((e) => e.status === 'SENT' || e.status === 'VIEWED');
          const d = daysUntil(y.dueDate);
          const steps: [boolean, string][] = [
            [!!y.registrationSubmittedAt, 'Annual registration (enrolment and policy)'],
            [!!y.scholarshipSignedAt, 'Sign the Scholarship Agreement renewal'],
            [!!y.agencySignedAt, 'Sign the Athlete Representation Agreement renewal'],
          ];
          return (
            <Reveal key={y.id} index={i}>
              <View style={[st.card, actionable && st.cardActive]}>
                <View style={st.cardHead}>
                  <View style={st.yearBox}>
                    <Eyebrow color={actionable ? colors.chalk : colors.slate500} style={{ fontSize: 9 }}>
                      Year
                    </Eyebrow>
                    <Display size={40} color={actionable ? colors.chalk : colors.ink}>
                      {y.yearNumber}
                    </Display>
                  </View>
                  <View style={{ flex: 1, gap: 3 }}>
                    <Text style={st.uni}>{y.award?.universityName}</Text>
                    <Text style={st.title}>Academic year {y.academicYear}</Text>
                    <Text style={st.muted}>
                      Anniversary {date(y.dueDate)} · {money(y.amount, y.award?.currency ?? 'INR')} this year
                    </Text>
                  </View>
                  <Badge status={y.status} />
                </View>

                {actionable ? (
                  <View style={{ gap: space.md, marginTop: space.lg }}>
                    <View style={[st.countdown, d < 0 && { backgroundColor: colors.brand600 }]}>
                      <Ionicons name="time-outline" size={16} color={colors.chalk} />
                      <Text style={st.countdownText}>{d >= 0 ? `Due in ${d} day${d === 1 ? '' : 's'}` : `${-d} day${d === -1 ? '' : 's'} overdue`}</Text>
                    </View>
                    {y.status !== 'DUE' ? (
                      <Notice tone="red" title={`Complete by ${date(y.deadline)}`}>
                        Or your scholarship will be (or stays) suspended.
                      </Notice>
                    ) : null}
                    <View style={{ gap: space.sm }}>
                      {steps.map(([done, label]) => (
                        <View key={label} style={st.step}>
                          <View style={[st.tick, done && st.tickDone]}>{done ? <Ionicons name="checkmark" size={14} color={colors.chalk} /> : null}</View>
                          <Text style={[st.stepText, done && st.stepDone]}>{label}</Text>
                        </View>
                      ))}
                    </View>
                    {!y.registrationSubmittedAt ? (
                      <Button title={`Register for Year ${y.yearNumber}`} icon="arrow-forward" onPress={() => router.push({ pathname: '/renewals/[id]', params: { id: y.id } })} />
                    ) : null}
                    {toSign.length ? (
                      <Button
                        title={`Sign ${toSign.length} renewal agreement${toSign.length > 1 ? 's' : ''}`}
                        icon="create-outline"
                        variant={y.registrationSubmittedAt ? 'primary' : 'secondary'}
                        onPress={() => router.push(toSign.length === 1 ? { pathname: '/agreements/[id]', params: { id: toSign[0].id } } : '/agreements')}
                      />
                    ) : y.registrationSubmittedAt && !(y.scholarshipSignedAt && y.agencySignedAt) ? (
                      <Text style={st.muted}>Registration received. Your renewal agreements will appear here to sign shortly.</Text>
                    ) : null}
                  </View>
                ) : y.status === 'RENEWED' ? (
                  <View style={st.renewed}>
                    <Ionicons name="checkmark-circle" size={18} color={colors.accent700} />
                    <Text style={st.renewedText}>Renewed on {date(y.renewedAt)}</Text>
                  </View>
                ) : y.status === 'UPCOMING' ? (
                  <Text style={[st.muted, { marginTop: space.md }]}>Opens 30 days before {date(y.dueDate)}. We will remind you.</Text>
                ) : null}
              </View>
            </Reveal>
          );
        })
      )}
    </ScrollView>
  );
}

const st = StyleSheet.create({
  wrap: { padding: space.lg, gap: space.lg, paddingBottom: space.xxl },
  lead: { fontSize: 14.5, color: colors.slate600, lineHeight: 21 },
  how: { backgroundColor: colors.brand600, borderRadius: radius.md, overflow: 'hidden' },
  howStep: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, paddingVertical: space.md },
  howRule: { borderTopWidth: 2, borderTopColor: 'rgba(255,253,248,0.8)' },
  howTitle: { color: colors.chalk, fontSize: 14.5, fontWeight: '800' },
  howText: { color: 'rgba(255,253,248,0.85)', fontSize: 13 },
  card: { backgroundColor: colors.chalk, borderRadius: radius.lg, padding: space.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line, ...shadow },
  cardActive: { borderTopWidth: 4, borderTopColor: colors.brand600 },
  cardHead: { flexDirection: 'row', gap: space.md, alignItems: 'flex-start' },
  yearBox: { width: 60, alignItems: 'center', paddingVertical: 6, borderRadius: radius.sm, backgroundColor: colors.paper2 },
  uni: { fontSize: 12.5, color: colors.slate500, fontWeight: '600' },
  title: { fontSize: 16, fontWeight: '800', color: colors.ink },
  muted: { fontSize: 13.5, color: colors.slate600, lineHeight: 19 },
  countdown: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', backgroundColor: colors.ink, borderRadius: radius.xs, paddingHorizontal: 10, paddingVertical: 6 },
  countdownText: { color: colors.chalk, fontSize: 13, fontWeight: '800' },
  step: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  tick: { width: 22, height: 22, borderRadius: 3, borderWidth: 2, borderColor: 'rgba(18,17,16,0.35)', alignItems: 'center', justifyContent: 'center' },
  tickDone: { backgroundColor: colors.brand600, borderColor: colors.brand600 },
  stepText: { flex: 1, fontSize: 14.5, color: colors.ink, fontWeight: '600' },
  stepDone: { color: colors.slate500, textDecorationLine: 'line-through' },
  renewed: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: space.md },
  renewedText: { fontSize: 14, fontWeight: '700', color: colors.accent700 },
});
