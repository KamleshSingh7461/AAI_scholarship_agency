import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { can } from '@aci/contracts';
import { useAuth } from '@/auth/auth-context';
import { api } from '@/lib/api';
import { day } from '@/lib/athletes';
import { money } from '@/lib/catalogue';
import { prettyPhone } from '@/lib/chats';
import { ago } from '@/lib/format';
import type { Letter } from '@/lib/letter';
import { mayDecide, nextStep, STAGE, stageKey } from '@/lib/stages';
import type { UniversityApplication } from '@/lib/types-university';
import { useApi } from '@/lib/use-api';
import { usePoll } from '@/lib/use-poll';
import { Badge, Button, Card, ErrorState, Loader, Notice, Row } from '@/ui/components';
import { Field } from '@/ui/field';
import { LetterField } from '@/ui/letter-field';
import { Screen } from '@/ui/screen';
import { Text } from '@/ui/text';
import { colors, space } from '@/ui/theme';
import { useToast } from '@/ui/toast';

/** One athlete who was sent to this university, and the decision. */
export default function ApplicationScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const toast = useToast();
  const { data: a, error, refreshing, reload, refresh } = useApi<UniversityApplication>(`/applications/${id}`);
  usePoll(reload, 60_000);
  const [ask, setAsk] = useState<'APPROVED' | 'REJECTED' | null>(null);
  const [note, setNote] = useState('');
  const [letter, setLetter] = useState<Letter | null>(null);
  const [busy, setBusy] = useState(false);

  if (!a) return error ? <ErrorState message={error.message} onRetry={reload} /> : <Loader />;
  const decides = can(user, 'awards.record');
  const open = decides && mayDecide(a);
  const stage = STAGE[stageKey(a)] ?? { label: a.status, tone: 'gray' as const };
  const letterId = a.universityApprovalDocumentId ?? a.approvalDocumentId;

  const send = async () => {
    setBusy(true);
    try {
      await api(`/applications/${id}/university-decision`, { body: { decision: ask, note: note.trim() || undefined, documentId: letter?.id } });
      toast(ask === 'APPROVED' ? 'Approved. Alumni Connect India now confirms it.' : 'Athlete rejected');
      setAsk(null);
      setNote('');
      setLetter(null);
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      // Also after a refusal: a colleague may have been faster
      await reload();
      setBusy(false);
    }
  };

  return (
    <Screen refreshing={refreshing} onRefresh={() => void refresh()}>
      <Stack.Screen options={{ title: a.athleteName }} />
      <Card title={a.applicationNo} right={<Badge label={stage.label} tone={stage.tone} />}>
        <Text style={st.text}>{nextStep(a, decides)}</Text>
        {open && !ask ? (
          <View style={{ gap: space.sm, marginTop: space.md }}>
            <Button title="Approve" onPress={() => setAsk('APPROVED')} />
            <Button title="Reject" variant="secondary" onPress={() => setAsk('REJECTED')} />
          </View>
        ) : null}
      </Card>
      {a.approvalReturnReason && mayDecide(a) ? (
        <Notice tone="red" title="Alumni Connect India sent your approval back">
          {a.approvalReturnReason}
        </Notice>
      ) : null}

      {open && ask ? (
        <Card title={ask === 'APPROVED' ? 'Approve this athlete?' : 'Reject this athlete?'}>
          <View style={{ gap: space.lg }}>
            <Text style={st.text}>
              {ask === 'APPROVED'
                ? 'Alumni Connect India checks your approval and confirms it. Then one of your seats is reserved, and the athlete gets the agreements to sign. The athlete is not told before that.'
                : 'The athlete is told that your university did not select them. You cannot change this afterwards.'}
            </Text>
            <Field label="Note for Alumni Connect India (optional)" value={note} onChangeText={setNote} multiline maxLength={1000} />
            <LetterField about="APPLICATION_DECISION" value={letter} onChange={setLetter} />
            <View style={{ gap: space.sm }}>
              <Button title={ask === 'APPROVED' ? 'Approve this athlete' : 'Reject this athlete'} loading={busy} onPress={() => void send()} />
              <Button title="Cancel" variant="ghost" disabled={busy} onPress={() => setAsk(null)} />
            </View>
          </View>
        </Card>
      ) : null}

      <Card title="Athlete">
        <Row label="Athlete ID" value={a.athleteCode} />
        <Row label="Sport" value={a.sport ?? '—'} />
        {a.athletePhone ? <Row label="Mobile" value={prettyPhone(a.athletePhone)} /> : null}
        {a.athleteEmail ? <Row label="Email" value={a.athleteEmail} /> : null}
        {a.guardian?.name ? <Row label="Guardian" value={[a.guardian.name, a.guardian.relation, a.guardian.phone].filter(Boolean).join(', ')} /> : null}
        {a.contactsShared === false ? <Row label="Contact" value="Through Alumni Connect India until the scholarship is awarded" /> : null}
        <Row label="Under 18" value={a.isMinor ? 'Yes, a guardian signs too' : 'No'} last />
        {can(user, 'athletes.profile') ? <Button title="Profile and documents" icon="person-outline" variant="secondary" style={{ marginTop: space.md }} onPress={() => router.push({ pathname: '/athletes/[id]', params: { id: a.athleteProfileId } })} /> : null}
      </Card>

      <Card title="Scholarship">
        <Row label="Name" value={a.programName} />
        <Row label="Course wanted" value={a.preferredCourse ?? '—'} />
        <Row label="Length" value={`${a.durationYears} years, from ${a.academicYear}`} />
        <Row label="Value per year" value={money(a.annualValue, a.currency)} />
        <Row label="All years together" value={money(a.totalValue, a.currency)} last />
        {a.statement ? (
          <View style={{ marginTop: space.md, gap: 4 }}>
            <Text style={{ fontSize: 14, fontWeight: '700' }}>In the athlete’s own words</Text>
            <Text style={{ fontSize: 15, lineHeight: 22 }}>{a.statement}</Text>
          </View>
        ) : null}
        {a.award ? <Button title="Open the student" variant="secondary" style={{ marginTop: space.md }} onPress={() => router.push({ pathname: '/students/[id]', params: { id: a.award!.id } })} /> : null}
      </Card>

      {a.universityDecisionAt || a.approvalRecordedAt ? (
        <Card title="Your decision">
          <Row label={a.status === 'UNIVERSITY_REJECTED' ? 'Rejected' : 'Approved'} value={day(a.universityDecisionAt ?? a.approvalRecordedAt)} />
          <Row label="Note" value={a.universityDecisionNote ?? a.approvalNote ?? '—'} last />
          {letterId && decides ? <Button title="Open your letter" icon="document-text-outline" variant="secondary" style={{ marginTop: space.md }} onPress={() => router.push({ pathname: '/file', params: { doc: letterId, title: 'Your letter' } })} /> : null}
        </Card>
      ) : null}

      <Card title="History">
        {[...a.history].reverse().map((h, i) => (
          <View key={h.id} style={[{ paddingVertical: 9, gap: 2 }, i > 0 && st.rule]}>
            <Text style={{ fontSize: 15, fontWeight: '700' }}>{h.toStatus === 'FORWARDED_TO_UNIVERSITY' ? 'Sent to you' : (STAGE[h.toStatus]?.label ?? h.toStatus)}</Text>
            {h.note ? <Text style={{ fontSize: 14, lineHeight: 20, color: colors.slate600 }}>{h.note}</Text> : null}
            <Text style={{ fontSize: 12.5, color: colors.slate500 }}>{ago(h.createdAt)}</Text>
          </View>
        ))}
      </Card>
    </Screen>
  );
}

const st = StyleSheet.create({
  text: { fontSize: 14.5, lineHeight: 21, color: colors.slate600 },
  rule: { borderTopWidth: 1, borderTopColor: colors.line },
});
