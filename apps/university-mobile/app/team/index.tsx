import { router } from 'expo-router';
import { dutyNames } from '@/lib/app-info';
import { prettyPhone } from '@/lib/chats';
import { ago, statusLabel, statusTone } from '@/lib/format';
import { mayChange, TEAM, type TeamList } from '@/lib/team';
import { useApi } from '@/lib/use-api';
import { usePoll } from '@/lib/use-poll';
import { Badge, Button, Card, ErrorState, Loader, Row } from '@/ui/components';
import { Screen } from '@/ui/screen';
import { Text } from '@/ui/text';
import { colors } from '@/ui/theme';

/** The head of the university decides who else signs in, and what each one may do. */
export default function Team() {
  const { data, error, refreshing, reload, refresh } = useApi<TeamList>(TEAM);
  usePoll(reload, 60_000);
  if (!data) return error ? <ErrorState message={error.message} onRetry={reload} /> : <Loader />;
  const active = data.items.filter((x) => x.status === 'ACTIVE');
  const gone = data.items.filter((x) => x.status !== 'ACTIVE');
  return (
    <Screen refreshing={refreshing} onRefresh={() => void refresh()}>
      <Text style={{ fontSize: 14.5, lineHeight: 21, color: colors.slate600 }}>
        Colleagues sign in to this app and the web portal with their own mobile number, and see only your university. {active.length} of {data.max} logins are in use.
      </Text>
      <Button title="Add a colleague" icon="person-add-outline" disabled={active.length >= data.max} onPress={() => router.push('/team/edit')} />
      {[...active, ...gone].map((c) => (
        <Card key={c.id} title={`${c.fullName ?? 'No name'}${c.you ? ' (you)' : ''}`} right={c.status === 'ACTIVE' ? undefined : <Badge label={c.status === 'DISABLED' ? 'Removed' : statusLabel(c.status)} tone={statusTone(c.status)} />}>
          <Row label="Mobile" value={prettyPhone(c.phone)} />
          <Row label="May do" value={dutyNames(c.universityAccess).join(', ')} />
          <Row label="Last sign-in" value={c.lastLoginAt ? ago(c.lastLoginAt) : 'Never'} last />
          {mayChange(c) ? <Button title="Change or remove" variant="secondary" style={{ marginTop: 12 }} onPress={() => router.push({ pathname: '/team/edit', params: { id: c.id } })} /> : null}
        </Card>
      ))}
      <Text style={{ fontSize: 13.5, lineHeight: 19, color: colors.slate500 }}>To change a head login, or to give a removed colleague access again, ask Alumni Connect India.</Text>
    </Screen>
  );
}
