import { Ionicons } from '@expo/vector-icons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { can } from '@aci/contracts';
import { useAuth } from '@/auth/auth-context';
import { api } from '@/lib/api';
import { activityLine, day, DOC_STATUS, docLabel, notReady, PROFILE_STATUS, type Activity, type Dossier } from '@/lib/athletes';
import { prettyPhone } from '@/lib/chats';
import { confirm } from '@/lib/confirm';
import { ago, statusLabel } from '@/lib/format';
import { useApi } from '@/lib/use-api';
import { usePoll } from '@/lib/use-poll';
import { Badge, Button, Card, ErrorState, Loader, Notice, Row } from '@/ui/components';
import { Field } from '@/ui/field';
import { AthleteWork, ProfileCards } from '@/ui/profile-cards';
import { Screen } from '@/ui/screen';
import { Text } from '@/ui/text';
import { colors, space } from '@/ui/theme';
import { useToast } from '@/ui/toast';

type Ask = { kind: 'CHANGES_REQUESTED' | 'REJECTED' | 'ID_REJECT' | 'ID_RESET'; text: string };
const ASK: Record<Ask['kind'], { title: string; note: string; button: string }> = {
  CHANGES_REQUESTED: { title: 'What should the athlete change?', note: 'The athlete gets this text and can edit the profile again.', button: 'Send back to the athlete' },
  REJECTED: { title: 'Why is the profile rejected?', note: 'The athlete gets this text.', button: 'Reject the profile' },
  ID_REJECT: { title: 'Why is the Aadhaar check rejected?', note: 'The athlete must upload ID, date of birth and address documents instead, and cannot use DigiLocker again. The athlete may see this text.', button: 'Reject the Aadhaar check' },
  ID_RESET: { title: 'Why should the athlete verify again?', note: 'This check is removed. Use it, for example, when the wrong Aadhaar was used. The athlete may see this text.', button: 'Let the athlete verify again' },
};

/** One profile: details, the Aadhaar check, the documents, and the decision. */
export default function CheckProfile() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const toast = useToast();
  const { user } = useAuth();
  const { data, error, refreshing, reload, refresh } = useApi<Dossier>(`/athletes/${id}`);
  const activity = useApi<{ items: Activity[] }>(`/athletes/${id}/activity`);
  const again = () => Promise.all([reload(), activity.reload()]);
  usePoll(again, 60_000);
  const [ask, setAsk] = useState<Ask | null>(null);
  const [busy, setBusy] = useState(false);

  if (!data) return error ? <ErrorState message={error.message} onRetry={reload} /> : <Loader />;
  const p = data.profile;
  const aad = p.identity;
  const name = [p.firstName, p.lastName].filter(Boolean).join(' ');
  const waits = notReady(data);
  const rejected = p.documents.some((d) => d.verificationStatus === 'REJECTED');

  const run = async (path: string, body: object, done: string) => {
    setBusy(true);
    try {
      await api(`/athletes/${id}/${path}`, { body });
      toast(done);
      setAsk(null);
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      // Also after a refusal: the profile may have changed since this screen was opened
      await again();
      setBusy(false);
    }
  };
  // The version is the one on this screen: refused when the athlete or a colleague changed something since
  const review = (decision: string, remarks: string | undefined, done: string) => run('review', { decision, remarks, version: p.updatedAt }, done);
  const verify = async () => {
    if (await confirm('Verify this profile?', `${name || 'The athlete'} is told that the profile is verified.`, 'Verify')) await review('VERIFIED', undefined, 'Profile verified');
  };
  const useAadhaar = async () => {
    if (await confirm('Use the Aadhaar details?', 'Name, date of birth and gender in the profile are changed to what Aadhaar shows.', 'Use them')) await run('identity/decision', { decision: 'APPROVE' }, 'Aadhaar details used');
  };
  const sendAsk = () => {
    const { kind, text } = ask!;
    const remarks = text.trim();
    if (kind === 'ID_REJECT') return run('identity/decision', { decision: 'REJECT', remarks }, 'Aadhaar check rejected');
    if (kind === 'ID_RESET') return run('identity/decision', { decision: 'RESET', remarks }, 'The athlete can verify again');
    return review(kind, remarks, kind === 'REJECTED' ? 'Profile rejected' : 'Sent back to the athlete');
  };
  const compare = (field: string, value: string, own: string) => (
    <View style={{ alignItems: 'flex-end', flexShrink: 1 }}>
      <Text style={{ fontSize: 14, fontWeight: '700', textAlign: 'right' }}>{value}</Text>
      {aad?.mismatch.includes(field) ? <Text style={{ fontSize: 13, fontWeight: '700', color: colors.brand700, textAlign: 'right' }}>Profile says: {own}</Text> : null}
    </View>
  );
  const askBox = ask ? (
    <Card>
      <Field label={ASK[ask.kind].title} hint={ASK[ask.kind].note} multiline maxLength={500} value={ask.text} onChangeText={(text) => setAsk({ ...ask, text })} autoFocus />
      <View style={{ gap: space.sm, marginTop: space.md }}>
        <Button title={ASK[ask.kind].button} loading={busy} disabled={!ask.text.trim()} onPress={() => void sendAsk()} />
        <Button title="Cancel" variant="ghost" onPress={() => setAsk(null)} />
      </View>
    </Card>
  ) : null;
  // The list is newest first, so this is the latest thing somebody did with the document
  const lastOn = (type: string) => {
    const x = activity.data?.items.find((i) => i.documentType === type);
    return x && `${activityLine({ ...x, documentType: null })}, ${ago(x.at)}`;
  };
  const rejectedText = p.documents.filter((d) => d.verificationStatus === 'REJECTED').map((d) => `${docLabel(d.type)}: ${d.remarks ?? 'please upload it again'}`).join('\n');

  return (
    <Screen refreshing={refreshing} onRefresh={() => void Promise.all([refresh(), activity.reload()])}>
      <Stack.Screen options={{ title: name || 'Profile' }} />
      <Card title={p.athleteCode ?? 'Profile'} right={<Badge label={PROFILE_STATUS[p.status]?.label ?? statusLabel(p.status)} tone={PROFILE_STATUS[p.status]?.tone} />}>
        <Row label="Name" value={name || '—'} />
        <Row label="Date of birth" value={`${day(p.dateOfBirth)}${data.completeness.isMinor ? ' (under 18)' : ''}`} />
        <Row label="Gender" value={statusLabel(p.gender)} />
        <Row label="Nationality" value={p.nationality ?? '—'} />
        <Row label="Mobile" value={prettyPhone(p.phone)} />
        {p.whatsappNumber && p.whatsappNumber !== p.phone ? <Row label="WhatsApp" value={prettyPhone(p.whatsappNumber)} /> : null}
        <Row label="Email" value={p.email ?? '—'} />
        <Row label="Address" value={[p.addressLine, p.city, p.state, p.zipCode, p.country].filter(Boolean).join(', ') || '—'} />
        {p.guardianName ? <Row label="Guardian" value={[p.guardianName, p.guardianRelation, p.guardianPhone, p.guardianEmail].filter(Boolean).join(', ')} /> : null}
        <Row label="Studies now" value={p.currentClass ? statusLabel(p.currentClass) : '—'} />
        <Row label="Sent" value={p.submittedAt ? day(p.submittedAt) : 'Not yet'} last />
        {p.profilePhotoDocumentId ? <Button title="Look at the photo" icon="person-outline" variant="secondary" style={{ marginTop: space.md }} onPress={() => router.push({ pathname: '/file', params: { doc: p.profilePhotoDocumentId!, title: 'Profile photo' } })} /> : null}
      </Card>
      {p.reviewRemarks ? (
        <Notice tone="gray" title={`Last remarks to the athlete${p.reviewedAt ? `, ${day(p.reviewedAt)}` : ''}`}>
          {p.reviewRemarks}
        </Notice>
      ) : null}
      {data.completeness.missing.length ? <Notice title="Something is missing">{data.completeness.missing.join(' · ')}</Notice> : null}

      {aad ? (
        <Card title="Aadhaar check" right={<Badge label={aad.status === 'REVIEW' ? 'Needs a decision' : aad.status === 'VERIFIED' ? 'Verified' : 'Rejected'} tone={aad.status === 'REVIEW' ? 'amber' : aad.status === 'VERIFIED' ? 'green' : 'red'} />}>
          {aad.status === 'REVIEW' ? <Text style={st.text}>Aadhaar and the profile do not match. Look at the documents or call the athlete before you decide.</Text> : null}
          <Row label="Name" value={compare('name', aad.verifiedName, name || '—')} />
          <Row label="Date of birth" value={compare('dateOfBirth', aad.verifiedDateOfBirth ? day(aad.verifiedDateOfBirth) : `Year ${aad.verifiedYearOfBirth} only`, day(p.dateOfBirth))} />
          <Row label="Gender" value={compare('gender', statusLabel(aad.verifiedGender), statusLabel(p.gender))} />
          <Row label="Agreed by" value={`${aad.consentBy === 'GUARDIAN' ? `Guardian ${aad.consentGuardianName ?? ''}` : 'The athlete'}, ${day(aad.consentAt)}`} last={!aad.verifiedAt && !aad.remarks} />
          {aad.verifiedAt ? <Row label="Checked" value={day(aad.verifiedAt)} last={!aad.remarks} /> : null}
          {aad.remarks ? <Row label="Remarks" value={aad.remarks} last /> : null}
          <View style={{ gap: space.sm, marginTop: space.md }}>
            {aad.status === 'REVIEW' ? <Button title="Use the Aadhaar details" loading={busy} onPress={() => void useAadhaar()} /> : null}
            {aad.status !== 'REJECTED' ? <Button title="Reject the Aadhaar check" variant="secondary" onPress={() => setAsk({ kind: 'ID_REJECT', text: '' })} /> : null}
            <Button title="Let the athlete verify again" variant="ghost" onPress={() => setAsk({ kind: 'ID_RESET', text: '' })} />
          </View>
        </Card>
      ) : null}
      {ask?.kind.startsWith('ID_') ? askBox : null}

      <Card title="Documents" style={{ paddingBottom: 0 }}>
        {!p.documents.length ? <Text style={[st.text, { paddingBottom: space.lg }]}>No documents uploaded.</Text> : null}
        {p.documents.map((d, i) => (
          <Pressable
            key={d.id}
            style={[st.doc, i > 0 && st.rule]}
            accessibilityRole="button"
            onPress={() => router.push({ pathname: '/checks/[id]/document', params: { id, row: d.id, file: d.documentId, type: d.type, status: d.verificationStatus } })}
          >
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ fontSize: 15.5, fontWeight: '700' }}>{docLabel(d.type)}</Text>
              {data.completeness.requiredDocuments.includes(d.type) ? null : <Text style={{ fontSize: 13, color: colors.slate500 }}>Not required</Text>}
              {lastOn(d.type) ? <Text style={{ fontSize: 13, color: colors.slate500 }}>{lastOn(d.type)}</Text> : null}
              {d.remarks ? <Text style={{ fontSize: 13, color: colors.brand700 }}>{d.remarks}</Text> : null}
            </View>
            <Badge label={DOC_STATUS[d.verificationStatus].label} tone={DOC_STATUS[d.verificationStatus].tone} />
            <Ionicons name="chevron-forward" size={18} color={colors.slate400} />
          </Pressable>
        ))}
      </Card>

      <ProfileCards profile={p} />

      {['SUBMITTED', 'CHANGES_REQUESTED', 'VERIFIED'].includes(p.status) ? (
        <View style={{ gap: space.sm }}>
          {p.status !== 'VERIFIED' ? (
            <>
              {rejected ? <Notice tone="red" title="A document is rejected">Send the profile back so the athlete can upload it again.</Notice> : waits ? <Text style={st.text}>{waits}</Text> : null}
              <Button title="Verify the profile" loading={busy && !ask} disabled={!!waits} onPress={() => void verify()} />
            </>
          ) : null}
          <Button title="Send back for changes" variant="secondary" onPress={() => setAsk({ kind: 'CHANGES_REQUESTED', text: rejectedText })} />
          {p.status !== 'VERIFIED' ? <Button title="Reject the profile" variant="ghost" onPress={() => setAsk({ kind: 'REJECTED', text: '' })} /> : null}
        </View>
      ) : null}
      {ask && !ask.kind.startsWith('ID_') ? askBox : null}

      <AthleteWork userId={p.userId} applications={can(user, 'applications.read')} requests={can(user, 'requests.manage')} />

      {activity.data?.items.length ? (
        <Card title="Who did what">
          {activity.data.items.slice(0, 15).map((a, i) => (
            <View key={i} style={[{ paddingVertical: 8 }, i > 0 && st.rule]}>
              <Text style={{ fontSize: 14, lineHeight: 20 }}>{activityLine(a)}</Text>
              {a.remarks ? <Text style={{ fontSize: 13, color: colors.slate600 }}>{a.remarks}</Text> : null}
              <Text style={{ fontSize: 12.5, color: colors.slate500 }}>{ago(a.at)}</Text>
            </View>
          ))}
        </Card>
      ) : null}
    </Screen>
  );
}

const st = StyleSheet.create({
  text: { fontSize: 14.5, lineHeight: 21, color: colors.slate600 },
  doc: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: 13, minHeight: 56 },
  rule: { borderTopWidth: 1, borderTopColor: colors.line },
});
