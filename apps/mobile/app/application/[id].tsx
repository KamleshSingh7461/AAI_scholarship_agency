import { Ionicons } from '@expo/vector-icons';
import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Display, Text } from '@/ui/text';
import { api } from '@/lib/api';
import { date, money, statusLabel } from '@/lib/format';
import type { Application } from '@/lib/types';
import { openDocument } from '@/lib/upload';
import { useApi } from '@/lib/use-api';
import { Badge, Button, Card, ErrorState, Loader, Notice, Row, Splits } from '@/ui/components';
import { TextField } from '@/ui/form';
import { colors, space } from '@/ui/theme';
import { useToast } from '@/ui/toast';
import { PayButton } from '@/payments/pay-button';
import { ConfirmCard } from '@/apply/confirm-card';

const FLOW = ['SUBMITTED', 'UNDER_REVIEW', 'FORWARDED_TO_UNIVERSITY', 'UNIVERSITY_APPROVED', 'AGREEMENTS_PENDING', 'AWARDED'];
const FLOW_LABEL: Record<string, string> = {
  SUBMITTED: 'Submitted',
  UNDER_REVIEW: 'Review by our team',
  FORWARDED_TO_UNIVERSITY: 'With the university',
  UNIVERSITY_APPROVED: 'Approved by the university',
  AGREEMENTS_PENDING: 'Pay the admin fee and sign',
  AWARDED: 'Scholarship awarded',
};
const ENDED = ['REJECTED', 'UNIVERSITY_REJECTED', 'WITHDRAWN', 'EXPIRED'];

export default function ApplicationScreen() {
  const { id, fresh } = useLocalSearchParams<{ id: string; fresh?: string }>();
  const router = useRouter();
  const q = useApi<Application>(id ? `/applications/mine/${encodeURIComponent(id)}` : null);
  const toast = useToast();
  const [withdrawing, setWithdrawing] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  // Back from a payment or signing: show the new status.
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

  if (q.loading && !q.data) return <Loader />;
  if (!q.data) return <ErrorState message={q.error?.message ?? 'Application not found.'} onRetry={q.reload} />;
  const a = q.data;
  const idx = FLOW.indexOf(a.status);
  const ended = ENDED.includes(a.status);
  const canWithdraw = !ended && a.status !== 'AWARDED';
  const award = a.award;

  const withdraw = () =>
    Alert.alert('Withdraw this application?', 'This cannot be undone. Application fees are not refunded on withdrawal.', [
      { text: 'Keep it', style: 'cancel' },
      {
        text: 'Withdraw',
        style: 'destructive',
        onPress: async () => {
          setBusy(true);
          try {
            await api(`/applications/mine/${a.id}/withdraw`, { method: 'POST', body: { note: reason.trim() || undefined } });
            setWithdrawing(false);
            toast('Application withdrawn', 'info');
            await q.refresh();
          } catch (e) {
            Alert.alert('Could not withdraw', (e as Error).message);
          } finally {
            setBusy(false);
          }
        },
      },
    ]);

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}>
      <Stack.Screen options={{ title: a.applicationNo }} />
      <ScrollView contentContainerStyle={st.wrap} refreshControl={<RefreshControl refreshing={q.refreshing} onRefresh={q.refresh} tintColor={colors.brand600} />}>
        <View>
          <Text style={st.uni}>{a.universityName}</Text>
          <Display size={32} style={{ marginTop: 4 }}>{a.programName}</Display>
          <View style={{ marginTop: space.sm }}>
            <Badge status={a.status} />
          </View>
        </View>

        {fresh && a.status === 'SUBMITTED' ? (
          <Notice tone="green" title="Application submitted">
            Our team will review it and keep you updated on WhatsApp. You can follow every step here.
          </Notice>
        ) : null}

        {a.toConfirm ? <ConfirmCard a={a} onDone={() => void q.refresh()} /> : null}

        {a.status === 'PAYMENT_PENDING' ? (
          <Notice
            tone="amber"
            title="Pay the application fee to submit your application"
            action={<PayButton kind="application" applicationId={a.id} title={`Pay ${money(a.feeTotalInr ?? 0)}`} amount={a.feeTotalInr} />}
          >
            {`${money(a.feeTotalInr ?? 0)}${a.feeBaseInr ? ` (${a.feeExplanation ?? 'application fee'} ${money(a.feeBaseInr)} + GST ${money(a.feeTaxInr ?? 0)})` : ''}. Pay by UPI, card, net banking or wallet.`}
          </Notice>
        ) : null}

        {a.status === 'AGREEMENTS_PENDING' ? (
          <Notice
            tone="green"
            title="Congratulations, the university approved you!"
            action={
              <View style={{ gap: space.sm }}>
                {!(award?.scholarshipSignedAt && award?.agencySignedAt) ? <Button title="Review and sign agreements" icon="arrow-forward" onPress={() => router.push('/agreements')} /> : null}
                {award?.agencyFeeStatus === 'PENDING' ? (
                  <PayButton kind="service" applicationId={a.id} title={`Pay admin fee ${money(award.agencyFeeTotalInr ?? 0)}`} amount={award.agencyFeeTotalInr} variant="dark" />
                ) : null}
              </View>
            }
          >
            {[
              award?.agencyFeeStatus === 'PENDING'
                ? `1. Pay the admin fee of ${money(award.agencyFeeTotalInr ?? 0)} (${(award.agencyFeeBps ?? 0) / 100}% of the total scholarship value, including GST), as agreed when you applied.`
                : award?.agencyFeeStatus === 'PAID' || award?.agencyFeeStatus === 'WAIVED'
                  ? `1. Admin fee ${award.agencyFeeStatus === 'WAIVED' ? 'waived' : 'paid'} ✓`
                  : null,
              award?.scholarshipSignedAt && award?.agencySignedAt ? '2. Agreements signed ✓' : '2. Sign your Scholarship Award Agreement and Athlete Representation Agreement.',
            ]
              .filter(Boolean)
              .join('\n')}
          </Notice>
        ) : null}

        {ended && a.rejectionReason ? <Notice tone="red" title={statusLabel(a.status)}>{a.rejectionReason}</Notice> : null}

        {!ended && a.status !== 'PAYMENT_PENDING' ? (
          <Card title={`Progress · ${Math.max(idx + 1, 0)} of ${FLOW.length}`}>
            <View style={{ marginBottom: space.md }}>
              <Splits total={FLOW.length} done={a.status === 'AWARDED' ? FLOW.length : Math.max(idx, 0)} current={a.status === 'AWARDED' ? undefined : idx} />
            </View>
            {FLOW.map((s, i) => {
              const done = i < idx || a.status === 'AWARDED';
              const now = i === idx && a.status !== 'AWARDED';
              return (
                <View key={s} style={st.step}>
                  <View style={[st.dot, done && st.dotDone, now && st.dotNow]}>{done ? <Ionicons name="checkmark" size={14} color={colors.chalk} /> : null}</View>
                  <Text style={[st.stepText, (done || now) && st.stepOn]}>{FLOW_LABEL[s]}</Text>
                  {now ? <Text style={st.now}>Now</Text> : null}
                </View>
              );
            })}
          </Card>
        ) : null}

        <Card title="Scholarship">
          <Row label="Intake" value={a.academicYear} />
          <Row label="Duration" value={`${a.durationYears} years`} />
          <Row label="Value per year" value={money(a.annualValue, a.currency)} />
          <Row label="Total value" value={money(a.totalValue, a.currency)} />
          <Row label="Application fee" value={a.feeTotalInr ? `${money(a.feeTotalInr)} · ${statusLabel(a.paymentStatus)}` : 'None'} />
          {a.preferredCourse ? <Row label="Preferred course" value={a.preferredCourse} /> : null}
          {award?.awardNo ? <Row label="Award no." value={award.awardNo} /> : null}
          {award?.agencyFeeInvoiceDocumentId ? (
            <Button
              title={`Tax invoice ${award.agencyFeeInvoiceNo ?? ''}`}
              variant="secondary"
              onPress={() => openDocument(award.agencyFeeInvoiceDocumentId!).catch((e) => Alert.alert('Could not open', (e as Error).message))}
              style={{ marginTop: space.md }}
            />
          ) : null}
        </Card>

        {a.history?.length ? (
          <Card title="Timeline">
            {[...a.history].reverse().map((h) => (
              <View key={h.id} style={st.event}>
                <Text style={st.eventDate}>{date(h.createdAt)}</Text>
                <Text style={st.eventTitle}>{statusLabel(h.toStatus)}</Text>
                {h.note ? <Text style={st.eventNote}>{h.note}</Text> : null}
              </View>
            ))}
          </Card>
        ) : null}

        {canWithdraw ? (
          withdrawing ? (
            <Card title="Withdraw application">
              <Text style={st.muted}>This cannot be undone. Application fees are not refunded on withdrawal.</Text>
              <View style={{ marginTop: space.md, gap: space.sm }}>
                <TextField label="Reason (optional)" value={reason} onChangeText={setReason} multiline maxLength={1000} />
                <Button title="Withdraw application" onPress={withdraw} loading={busy} />
                <Button title="Cancel" variant="ghost" onPress={() => setWithdrawing(false)} />
              </View>
            </Card>
          ) : (
            <Button title="Withdraw this application" variant="ghost" onPress={() => setWithdrawing(true)} />
          )
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const st = StyleSheet.create({
  wrap: { padding: space.lg, gap: space.lg, paddingBottom: space.xxl },
  uni: { fontSize: 13, fontWeight: '700', color: colors.slate500 },
  name: { fontSize: 22, fontWeight: '800', color: colors.ink, marginTop: 4 },
  muted: { fontSize: 14, color: colors.slate500, lineHeight: 20 },
  step: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 7 },
  dot: { width: 22, height: 22, borderRadius: 3, borderWidth: 2, borderColor: colors.slate300, alignItems: 'center', justifyContent: 'center' },
  dotDone: { backgroundColor: colors.brand600, borderColor: colors.brand600 },
  dotNow: { borderColor: colors.brand600, backgroundColor: colors.brand50 },
  tick: { color: colors.white, fontSize: 12, fontWeight: '800' },
  stepText: { flex: 1, fontSize: 15, color: colors.slate400 },
  stepOn: { color: colors.ink, fontWeight: '600' },
  now: { fontSize: 12, fontWeight: '800', color: colors.brand600, textTransform: 'uppercase' },
  event: { paddingVertical: space.sm, borderTopWidth: 1, borderTopColor: colors.slate100 },
  eventDate: { fontSize: 12, color: colors.slate500 },
  eventTitle: { fontSize: 15, fontWeight: '700', color: colors.ink, marginTop: 2 },
  eventNote: { fontSize: 13, color: colors.slate600, marginTop: 2, lineHeight: 19 },
});
