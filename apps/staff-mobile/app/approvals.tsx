import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { api } from '@/lib/api';
import { useApprovals, type WaitingRefund } from '@/lib/approvals';
import { isLive, money, type Publishable } from '@/lib/catalogue';
import { confirm } from '@/lib/confirm';
import { ago } from '@/lib/format';
import { usePoll } from '@/lib/use-poll';
import { Button, Card, EmptyState, ErrorState, Loader, NavRow, Row } from '@/ui/components';
import { Field } from '@/ui/field';
import { REASON_MIN, useSecondPerson } from '@/ui/publish-card';
import { Screen } from '@/ui/screen';
import { Text } from '@/ui/text';
import { colors, space } from '@/ui/theme';
import { useToast } from '@/ui/toast';

const changes = (n: number) => (n === 1 ? '1 change' : `${n} changes`);

/** What waits for a second person: universities, scholarships and larger refunds. */
export default function Approvals() {
  const a = useApprovals();
  usePoll(a.reload, 30_000);
  const [pulling, setPulling] = useState(false);
  const none = !a.universities.length && !a.programs.length && !a.refunds.length;
  if (a.loading) return <Loader />;
  if (a.error && none) return <ErrorState message={a.error.message} onRetry={() => void a.reload()} />;
  const list = (title: string, items: Publishable[], open: (id: string) => void) =>
    items.length ? (
      <Card title={title} style={{ paddingBottom: 0 }}>
        <View style={{ marginHorizontal: -space.lg }}>
        {items.map((x, i) => (
          <NavRow key={x.id} first={i === 0} title={x.name} sub={`${isLive(x) ? changes(Object.keys(x.pendingChanges ?? {}).length) : 'New'} · sent ${ago(x.submittedAt!)}`} onPress={() => open(x.id)} />
        ))}
        </View>
      </Card>
    ) : null;
  return (
    <Screen
      refreshing={pulling}
      onRefresh={async () => {
        setPulling(true);
        await a.reload();
        setPulling(false);
      }}
    >
      {none ? <EmptyState title="All done" body="Nothing waits for your approval." /> : null}
      {a.refunds.map((r) => (
        <Refund key={r.id} r={r} onDone={a.reload} />
      ))}
      {list('Universities', a.universities, (id) => router.push({ pathname: '/catalogue/university/[id]', params: { id } }))}
      {list('Scholarships', a.programs, (id) => router.push({ pathname: '/catalogue/scholarship/[id]', params: { id } }))}
    </Screen>
  );
}

function Refund({ r, onDone }: { r: WaitingRefund; onDone: () => Promise<unknown> }) {
  const toast = useToast();
  const { blocked, needsReason } = useSecondPerson([r.requestedById]);
  const own = blocked || needsReason;
  const [solo, setSolo] = useState('');
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const post = async (action: 'approve' | 'refuse', body: object, done: string) => {
    setBusy(true);
    try {
      await api(`/payments/refunds/${r.id}/${action}`, { body });
      toast(done);
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      await onDone();
      setBusy(false);
    }
  };
  const approve = async () => {
    if (await confirm(`Refund ${money(r.amount, r.currency)}?`, `The money goes back to ${r.customer ?? 'the person who paid'} now. This cannot be undone.`, 'Refund')) {
      await post('approve', needsReason ? { soloReason: solo.trim() } : {}, 'Refund sent');
    }
  };
  return (
    <Card title="Refund">
      <Text style={{ fontSize: 24, fontWeight: '800', marginBottom: space.sm }}>{money(r.amount, r.currency)}</Text>
      <Row label="To" value={r.customer ?? '—'} />
      <Row label="Payment" value={`${r.orderNo}, ${r.description}`} />
      <Row label="Paid" value={`${money(r.paid, r.currency)}${r.refunded ? ` (${money(r.refunded, r.currency)} already refunded)` : ''}`} />
      <Row label="Reason" value={r.reason} />
      <Row label="Asked by" value={`${own ? 'You' : (r.requestedBy ?? 'A colleague')}, ${ago(r.createdAt)}`} last />
      <View style={{ gap: space.sm, marginTop: space.md }}>
        {note !== null ? (
          <>
            <Field label={own ? 'Why do you take it back?' : 'Why not?'} maxLength={500} value={note} onChangeText={setNote} autoFocus />
            <Button title={own ? 'Take it back' : 'Refuse the refund'} loading={busy} disabled={note.trim().length < 3} onPress={() => void post('refuse', { note: note.trim() }, own ? 'Taken back' : 'Refused')} />
            <Button title="Cancel" variant="ghost" onPress={() => setNote(null)} />
          </>
        ) : (
          <>
            {blocked ? <Text style={{ fontSize: 14.5, lineHeight: 21, color: colors.slate600 }}>You asked for this, so somebody else has to approve it.</Text> : null}
            {needsReason ? <Field label="You asked for this yourself. Why is nobody else checking it?" hint={`At least ${REASON_MIN} characters. It is kept in the activity log.`} multiline maxLength={1000} value={solo} onChangeText={setSolo} /> : null}
            {!blocked ? <Button title="Approve the refund" loading={busy} disabled={needsReason && solo.trim().length < REASON_MIN} onPress={() => void approve()} /> : null}
            <Button title={own ? 'Take it back' : 'Refuse'} variant="secondary" onPress={() => setNote('')} />
          </>
        )}
      </View>
    </Card>
  );
}
