import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { can } from '@aci/contracts';
import { useAuth } from '@/auth/auth-context';
import { api } from '@/lib/api';
import { day, PROFILE_STATUS, type AthleteBasics } from '@/lib/athletes';
import { money } from '@/lib/catalogue';
import { prettyPhone } from '@/lib/chats';
import { ago, statusLabel, statusTone } from '@/lib/format';
import { remindAbout } from '@/lib/remind-about';
import { applicationStep, stageOf, STAGES, waitsForAthlete, type ApplicationDetail } from '@/lib/scholarships';
import { useApi } from '@/lib/use-api';
import { usePoll } from '@/lib/use-poll';
import { Badge, Button, Card, ErrorState, Loader, Notice, Row, Splits } from '@/ui/components';
import { Field } from '@/ui/field';
import { Screen } from '@/ui/screen';
import { Text } from '@/ui/text';
import { colors, space } from '@/ui/theme';
import { useToast } from '@/ui/toast';

type Action = 'review' | 'forward' | 'reject';
const ACTION: Record<Action, { button: string; title: string; hint: string; done: string }> = {
  review: { button: 'Start the check', title: 'Start the check?', hint: 'A note is not needed. If you write one, it goes into the history.', done: 'You are checking this application' },
  forward: { button: 'Send to the university', title: 'Send to the university?', hint: 'The university then sees this application and the verified profile. A note goes into the history.', done: 'Sent to the university' },
  reject: { button: 'Reject', title: 'Why is it rejected?', hint: 'The athlete gets this text.', done: 'Application rejected' },
};

/** One application: where it stands, who applied for what, and the next step of the check. */
export default function ApplicationScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user, phone } = useAuth();
  const toast = useToast();
  const { data: a, error, refreshing, reload, refresh } = useApi<ApplicationDetail>(`/applications/${id}`);
  const profile = useApi<AthleteBasics>(a ? `/athletes/${a.athleteProfileId}/basics` : null);
  const again = () => Promise.all([reload(), profile.reload()]);
  usePoll(again, 60_000);
  const [ask, setAsk] = useState<{ kind: Action; text: string } | null>(null);
  const [note, setNote] = useState('');
  const [terms, setTerms] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!a) return error ? <ErrorState message={error.message} onRetry={reload} /> : <Loader />;
  const step = applicationStep(a);
  const stage = stageOf(a.status);
  const may = can(user, 'applications.review');
  const p = profile.data;
  const verified = p?.status === 'VERIFIED';
  const mayOpen = can(user, 'athletes.profile') && phone?.phone.idChecks === 'APPROVED';
  const c = a.agencyConsent;

  const run = async (path: string, body: object, done: string) => {
    if (busy) return false;
    setBusy(true);
    try {
      await api(`/applications/${id}/${path}`, { body });
      toast(done);
      return true;
    } catch (e) {
      toast((e as Error).message, 'error');
      return false;
    } finally {
      // Also after a refusal: a colleague may have been faster
      await again();
      setBusy(false);
    }
  };
  const send = async () => {
    const { kind, text } = ask!;
    const body = kind === 'reject' ? { reason: text.trim() } : { note: text.trim() || undefined };
    if (await run(kind, body, ACTION[kind].done)) setAsk(null);
  };

  return (
    <Screen refreshing={refreshing} onRefresh={() => void Promise.all([refresh(), profile.reload()])}>
      <Stack.Screen options={{ title: a.athleteName }} />
      <Card title={a.applicationNo} right={<Badge label={statusLabel(a.status)} tone={statusTone(a.status)} />}>
        {stage !== null ? (
          <View style={{ gap: 6, marginBottom: space.md }}>
            <Splits total={STAGES.length} done={stage} current={stage} />
            <Text style={{ fontSize: 13, color: colors.slate600 }}>{stage < STAGES.length ? `Step ${stage + 1} of ${STAGES.length}: ${STAGES[stage]}` : 'All steps done'}</Text>
          </View>
        ) : null}
        <Text style={st.text}>{step.next}</Text>
        {may && step.can.length && !ask ? (
          <View style={{ gap: space.sm, marginTop: space.md }}>
            {step.can.includes('forward') && p && !verified ? <Text style={st.text}>It can go to the university once the profile is verified.</Text> : null}
            {step.can.map((k) => (
              <Button key={k} title={ACTION[k].button} variant={k === 'reject' ? 'ghost' : 'primary'} disabled={busy || (k === 'forward' && !verified)} onPress={() => setAsk({ kind: k, text: '' })} />
            ))}
          </View>
        ) : null}
      </Card>

      {ask ? (
        <Card title={ACTION[ask.kind].title}>
          <Field value={ask.text} onChangeText={(text) => setAsk({ ...ask, text })} multiline maxLength={1000} accessibilityLabel={ACTION[ask.kind].title} hint={ACTION[ask.kind].hint} />
          <View style={{ gap: space.sm, marginTop: space.md }}>
            <Button title={ACTION[ask.kind].button} loading={busy} disabled={ask.kind === 'reject' && ask.text.trim().length < 3} onPress={() => void send()} />
            <Button title="Cancel" variant="ghost" onPress={() => setAsk(null)} />
          </View>
        </Card>
      ) : null}

      {a.approvalRecordedAt ? (
        <Notice title="The approval waits for a second person">
          The university said yes, recorded {ago(a.approvalRecordedAt)}. An admin confirms it in the web portal; until then nothing is awarded.
          {a.approvalNote ? ` Note: ${a.approvalNote}` : ''}
        </Notice>
      ) : null}
      {waitsForAthlete(a) ? (
        <Notice title="Waiting for the athlete">
          {`They have to choose a course and accept the admin fee before it can go to the university. Asked ${a.confirmAskCount ?? 1} time${(a.confirmAskCount ?? 1) === 1 ? '' : 's'} on WhatsApp, last ${ago(a.confirmAskedAt!)}.`}
        </Notice>
      ) : !c && ['SUBMITTED', 'UNDER_REVIEW'].includes(a.status) ? (
        <Notice title="No consent to the admin fee">
          {a.createdByStaffId ? 'Our team created this application, so the athlete has not agreed online.' : 'This application is older than the online consent.'} Get the consent in writing before it goes to the university.
        </Notice>
      ) : null}
      {a.rejectionReason ? (
        <Notice tone="red" title="Rejected">
          {a.rejectionReason}
        </Notice>
      ) : null}
      {a.universityDecisionNote ? <Notice title="Note of the university">{a.universityDecisionNote}</Notice> : null}

      <Card title="Athlete" right={p ? <Badge label={PROFILE_STATUS[p.status]?.label ?? statusLabel(p.status)} tone={PROFILE_STATUS[p.status]?.tone} /> : undefined}>
        <Row label="Code" value={a.athleteCode} />
        <Row label="Sport" value={a.sport ?? '—'} />
        <Row label="Mobile" value={prettyPhone(a.athletePhone)} />
        <Row label="Email" value={a.athleteEmail ?? '—'} />
        <Row label="Under 18" value={a.isMinor ? 'Yes, a guardian signs too' : 'No'} />
        <Row label="Member" value={a.memberUntil && new Date(a.memberUntil) > new Date() ? `Until ${day(a.memberUntil)}` : 'No'} last />
        <View style={{ gap: space.sm, marginTop: space.md }}>
          {mayOpen ? <Button title="Check profile and documents" variant="secondary" onPress={() => router.push({ pathname: '/checks/[id]', params: { id: a.athleteProfileId } })} /> : null}
          <Button title="Open the athlete" variant={mayOpen ? 'ghost' : 'secondary'} onPress={() => router.push({ pathname: '/athletes/[id]', params: { id: a.athleteProfileId } })} />
          <Button title="Remind me" icon="alarm-outline" variant="ghost" onPress={() => remindAbout('ATHLETE', a.athleteProfileId, a.athleteName)} />
        </View>
      </Card>

      <Card title="Scholarship">
        <Row label="University" value={a.universityName} />
        <Row label="Scholarship" value={a.programName} />
        <Row label="Length" value={`${a.durationYears} years, from ${a.academicYear}`} />
        <Row label="Course wanted" value={a.preferredCourse ?? '—'} />
        <Row label="Value per year" value={money(a.annualValue, a.currency)} />
        <Row label="All years together" value={money(a.totalValue, a.currency)} />
        <Row label="Application fee" value={a.feeWaived ? 'Waived' : a.feeTotalInr ? `${money(a.feeTotalInr)}, ${statusLabel(a.paymentStatus).toLowerCase()}` : 'No fee'} />
        <Row label="Sent" value={a.submittedAt ? day(a.submittedAt) : '—'} last />
        {a.statement ? (
          <View style={{ marginTop: space.md, gap: 4 }}>
            <Text style={{ fontSize: 14, fontWeight: '700' }}>In the athlete’s own words</Text>
            <Text style={{ fontSize: 15, lineHeight: 22 }}>{a.statement}</Text>
          </View>
        ) : null}
        {a.award && can(user, 'awards.read') ? <Button title="Open the student" variant="secondary" style={{ marginTop: space.md }} onPress={() => router.push({ pathname: '/students/[id]', params: { id: a.award!.id } })} /> : null}
      </Card>

      {c ? (
        <Card title="Consent to the admin fee" right={<Badge label="Agreed" tone="green" />}>
          <Row label="Agreed by" value={c.acceptedByName ?? 'The athlete'} />
          <Row label="When" value={day(c.acceptedAt)} />
          <Row label="Fee" value={`${c.feeBps / 100}% of the value, about ${money(c.estimatedFee, c.currency)}`} />
          <Row label="Terms" value={c.version} last={!terms} />
          {terms ? (
            <>
              <Row label="Address of the device" value={c.ip ?? '—'} />
              <Row label="Device" value={c.userAgent ?? '—'} />
              <Row label="Fingerprint of the text" value={c.textSha256} last />
              <Text style={{ fontSize: 14, lineHeight: 21, marginTop: space.md }}>{c.text}</Text>
            </>
          ) : null}
          <Button title={terms ? 'Hide the text' : 'Show the text they agreed to'} variant="ghost" onPress={() => setTerms((v) => !v)} />
        </Card>
      ) : null}

      <Card title="Notes for the team">
        {a.notes.map((n, i) => (
          <View key={n.id} style={[{ paddingVertical: 9, gap: 2 }, i > 0 && st.rule]}>
            <Text style={{ fontSize: 15, lineHeight: 21 }}>{n.body}</Text>
            <Text style={st.small}>
              {n.authorName ?? 'Staff'}, {ago(n.createdAt)}
            </Text>
          </View>
        ))}
        {may ? (
          <View style={{ gap: space.sm, marginTop: a.notes.length ? space.sm : 0 }}>
            <Field value={note} onChangeText={setNote} multiline maxLength={2000} placeholder="The athlete does not see this" accessibilityLabel="New note" />
            {note.trim() ? <Button title="Add the note" variant="secondary" loading={busy} onPress={() => void run('notes', { body: note.trim() }, 'Note added').then((ok) => ok && setNote(''))} /> : null}
          </View>
        ) : null}
      </Card>

      <Card title="History">
        {[...a.history].reverse().map((h, i) => (
          <View key={h.id} style={[{ paddingVertical: 9, gap: 2 }, i > 0 && st.rule]}>
            <Text style={{ fontSize: 15, fontWeight: '700' }}>{statusLabel(h.toStatus)}</Text>
            {h.note ? <Text style={{ fontSize: 14, lineHeight: 20, color: colors.slate600 }}>{h.note}</Text> : null}
            <Text style={st.small}>
              {h.actorRole ? statusLabel(h.actorRole) : 'System'}, {ago(h.createdAt)}
            </Text>
          </View>
        ))}
      </Card>
    </Screen>
  );
}

const st = StyleSheet.create({
  text: { fontSize: 14.5, lineHeight: 21, color: colors.slate600 },
  small: { fontSize: 12.5, color: colors.slate500 },
  rule: { borderTopWidth: 1, borderTopColor: colors.line },
});
