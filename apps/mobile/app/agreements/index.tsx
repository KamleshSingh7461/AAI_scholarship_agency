import { Ionicons } from '@expo/vector-icons';
import { Stack, useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef } from 'react';
import { Alert, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { date, daysUntil } from '@/lib/format';
import type { Envelope } from '@/lib/types';
import { openDocument } from '@/lib/upload';
import { useApi } from '@/lib/use-api';
import { AGREEMENT_LABEL } from '@/profile/options';
import { Badge, Button, EmptyState, ErrorState, Loader, Notice } from '@/ui/components';
import { PressableScale, Reveal } from '@/ui/motion';
import { Display, Eyebrow, Text } from '@/ui/text';
import { colors, radius, shadow, space } from '@/ui/theme';

const OPEN = ['SENT', 'VIEWED'];
// Voided / expired envelopes were replaced by a newer issue: only signed or declined ones are kept, as on the portal.
const DONE = ['SIGNED', 'COMPLETED', 'DECLINED'];

/** Agreements to sign (Scholarship Award + Athlete Representation, and the yearly renewals) and the signed ones. */
export default function AgreementsScreen() {
  const router = useRouter();
  const q = useApi<Envelope[]>('/esign/envelopes/mine');
  const first = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (first.current) {
        first.current = false;
        return;
      }
      void q.refresh();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []),
  );

  if (q.loading && !q.data) return <Loader label="Loading agreements" />;
  if (!q.data) return <ErrorState message={q.error?.message ?? 'Could not load your agreements.'} onRetry={q.reload} />;
  const open = q.data.filter((e) => OPEN.includes(e.status));
  const done = q.data.filter((e) => DONE.includes(e.status));

  return (
    <ScrollView contentContainerStyle={st.wrap} refreshControl={<RefreshControl refreshing={q.refreshing} onRefresh={q.refresh} tintColor={colors.brand600} />}>
      <Stack.Screen options={{ title: 'Agreements' }} />
      <Text style={st.lead}>Every scholarship needs two signed agreements before it starts, and again each year to renew: the Scholarship Award Agreement and the Athlete Representation Agreement.</Text>

      {open.length ? (
        <View style={{ gap: space.md }}>
          <Notice tone="amber" title={`${open.length} agreement${open.length > 1 ? 's' : ''} to sign`}>
            Read each one carefully. Signing is legally binding.
          </Notice>
          {open.map((e, i) => {
            const left = daysUntil(e.expiresAt);
            return (
              <Reveal key={e.id} index={i}>
                <PressableScale onPress={() => router.push({ pathname: '/agreements/[id]', params: { id: e.id } })} style={st.toSign} accessibilityRole="button" accessibilityLabel={`Review and sign ${e.title}`}>
                  <View style={st.toSignBand}>
                    <Eyebrow color="rgba(255,253,248,0.85)">To sign</Eyebrow>
                    <Eyebrow color={colors.chalk}>{left > 0 ? `${left} day${left === 1 ? '' : 's'} left` : 'Due today'}</Eyebrow>
                  </View>
                  <View style={{ padding: space.lg, gap: 6 }}>
                    <Eyebrow>{AGREEMENT_LABEL[e.agreementType] ?? e.agreementType}</Eyebrow>
                    <Display size={26}>{e.title}</Display>
                    {e.guardian ? <Text style={st.muted}>Co-signed by {e.guardian.name}</Text> : null}
                    <Text style={st.muted}>Sign by {date(e.expiresAt)}</Text>
                    <View style={st.cta}>
                      <Text style={st.ctaText}>Review and sign</Text>
                      <Ionicons name="arrow-forward" size={18} color={colors.chalk} />
                    </View>
                  </View>
                </PressableScale>
              </Reveal>
            );
          })}
        </View>
      ) : null}

      {!open.length && !done.length ? (
        <EmptyState title="No agreements yet" body="When a university approves your application, your agreements appear here for signing." />
      ) : null}

      {done.length ? (
        <View style={{ gap: space.md }}>
          <View style={st.sectionHead}>
            <Display size={24}>Signed and past</Display>
          </View>
          {done.map((e) => (
            <View key={e.id} style={st.doneRow}>
              <View style={[st.rule, e.status === 'DECLINED' && { backgroundColor: colors.brand600 }]} />
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={st.doneTitle}>{e.title}</Text>
                <Text style={st.muted}>{e.signedAt ? `Signed ${date(e.signedAt)}` : e.declinedAt ? `Declined ${date(e.declinedAt)}` : AGREEMENT_LABEL[e.agreementType]}</Text>
                <Badge status={e.status} />
              </View>
              {e.signedDocumentId ? (
                <Button
                  title="Copy"
                  icon="document-text-outline"
                  variant="secondary"
                  style={{ minHeight: 44, paddingHorizontal: space.md }}
                  onPress={() => openDocument(e.signedDocumentId!).catch((err) => Alert.alert('Could not open', (err as Error).message))}
                />
              ) : null}
            </View>
          ))}
        </View>
      ) : null}
    </ScrollView>
  );
}

const st = StyleSheet.create({
  wrap: { padding: space.lg, gap: space.xl, paddingBottom: space.xxl },
  lead: { fontSize: 14.5, color: colors.slate600, lineHeight: 21 },
  muted: { fontSize: 13.5, color: colors.slate500 },
  toSign: { backgroundColor: colors.chalk, borderRadius: radius.lg, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line, ...shadow },
  toSignBand: { flexDirection: 'row', justifyContent: 'space-between', backgroundColor: colors.brand600, paddingHorizontal: space.lg, paddingVertical: space.sm },
  cta: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: space.sm, backgroundColor: colors.ink, borderRadius: radius.sm, paddingHorizontal: space.lg, minHeight: 44, marginTop: space.md },
  ctaText: { color: colors.chalk, fontSize: 15, fontWeight: '800' },
  sectionHead: { borderBottomWidth: 2, borderBottomColor: colors.ink, paddingBottom: space.sm },
  doneRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: colors.chalk, borderRadius: radius.lg, padding: space.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  rule: { width: 4, alignSelf: 'stretch', backgroundColor: colors.accent600, borderRadius: 2 },
  doneTitle: { fontSize: 15, fontWeight: '800', color: colors.ink },
});
