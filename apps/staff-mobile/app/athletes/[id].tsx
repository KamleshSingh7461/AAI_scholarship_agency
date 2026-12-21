import { router, Stack, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { can } from '@aci/contracts';
import { useAuth } from '@/auth/auth-context';
import { IdCheckCard } from '@/auth/id-check-card';
import { day, DOC_STATUS, docLabel, PROFILE_STATUS, type AthleteBasics, type AthleteDoc } from '@/lib/athletes';
import { prettyPhone } from '@/lib/chats';
import { statusLabel } from '@/lib/format';
import { useOpenChat } from '@/lib/open-chat';
import { remindAbout } from '@/lib/remind-about';
import { useApi } from '@/lib/use-api';
import { usePoll } from '@/lib/use-poll';
import { Badge, Button, Card, ErrorState, Loader, Row } from '@/ui/components';
import { AthleteWork } from '@/ui/profile-cards';
import { Screen } from '@/ui/screen';
import { Text } from '@/ui/text';
import { colors, space } from '@/ui/theme';
import { useToast } from '@/ui/toast';

/** Who the athlete is and what they still have to do. Birth date, address and documents stay with the people who check them. */
export default function Athlete() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user, phone } = useAuth();
  const chat = useOpenChat();
  const toast = useToast();
  const { data: a, error, refreshing, reload, refresh } = useApi<AthleteBasics & { missing: string[]; documents: { type: string; status: AthleteDoc['verificationStatus'] }[] }>(`/athletes/${id}/basics`);
  usePoll(reload, 60_000);

  if (!a) return error ? <ErrorState message={error.message} onRetry={reload} /> : <Loader />;
  const status = PROFILE_STATUS[a.status];
  const verifier = can(user, 'athletes.verify');
  const mayCheck = verifier && phone?.phone.idChecks === 'APPROVED';
  const openCheck = () => router.push({ pathname: '/checks/[id]', params: { id } });
  const openDocument = mayCheck ? openCheck : () => toast(phone?.phone.idChecks === 'ASKED' ? 'Documents open once an admin approves this phone.' : 'Documents are locked. Ask an admin to approve this phone first.', 'error');
  return (
    <Screen refreshing={refreshing} onRefresh={() => void refresh()}>
      <Stack.Screen options={{ title: a.fullName ?? 'Athlete' }} />
      <Card title={a.athleteCode ?? 'Athlete'} right={<Badge label={status?.label ?? statusLabel(a.status)} tone={status?.tone} />}>
        <Row label="Name" value={a.fullName ?? 'Not entered yet'} />
        <Row label="Mobile" value={prettyPhone(a.phone)} />
        <Row label="Sport" value={a.primarySport ?? 'Not entered yet'} />
        <Row label="Under 18" value={a.isMinor ? 'Yes' : 'No'} />
        <Row label="Aadhaar check" value={a.aadhaarVerified ? 'Done' : 'Not done'} />
        <Row label="Profile sent" value={a.submittedAt ? day(a.submittedAt) : 'Not yet'} last />
        <View style={{ gap: space.sm, marginTop: space.md }}>
          {can(user, 'inbox.use') ? <Button title="Open the WhatsApp chat" loading={chat.opening} onPress={() => void chat.open(a.phone)} /> : null}
          <Button title="Remind me" icon="alarm-outline" variant="secondary" onPress={() => remindAbout('ATHLETE', id, a.fullName ?? a.athleteCode)} />
        </View>
      </Card>

      <Card title="What the athlete has to do">
        {a.missing.length ? (
          <View style={{ gap: 7 }}>
            {a.missing.map((m) => (
              <Text key={m} style={{ fontSize: 15, lineHeight: 21 }}>
                • {m}
              </Text>
            ))}
          </View>
        ) : (
          <Text style={{ fontSize: 15, lineHeight: 21, color: colors.slate600 }}>{NOTHING[a.status] ?? 'Nothing right now.'}</Text>
        )}
      </Card>

      {verifier ? <IdCheckCard /> : null}
      <Card title="Documents">
        {a.documents.map((d, i) => (
          <Row key={d.type} label={docLabel(d.type)} value={<Badge label={DOC_STATUS[d.status].label} tone={DOC_STATUS[d.status].tone} />} onPress={verifier ? openDocument : undefined} last={i === a.documents.length - 1} />
        ))}
        {!a.documents.length ? <Text style={{ fontSize: 15, color: colors.slate600 }}>Nothing uploaded yet.</Text> : null}
        {mayCheck ? <Button title="Open the profile and documents" style={{ marginTop: space.md }} onPress={openCheck} /> : null}
        {!verifier && a.documents.length ? <Text style={{ fontSize: 13.5, lineHeight: 19, color: colors.slate500, marginTop: space.sm }}>Only verifiers can open the files.</Text> : null}
      </Card>

      <AthleteWork userId={a.userId} applications={can(user, 'applications.read')} requests={can(user, 'requests.manage')} />
    </Screen>
  );
}

const NOTHING: Record<string, string> = {
  SUBMITTED: 'Nothing. The profile is sent and our team has to check it.',
  VERIFIED: 'Nothing. The profile is verified.',
  REJECTED: 'Nothing. The profile was rejected.',
};
