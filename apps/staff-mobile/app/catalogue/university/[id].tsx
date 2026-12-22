import { router, Stack, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { can } from '@aci/contracts';
import { useAuth } from '@/auth/auth-context';
import { day } from '@/lib/athletes';
import { prettyPhone } from '@/lib/chats';
import { stateOf, type Allocation, type University } from '@/lib/catalogue';
import { statusLabel, statusTone } from '@/lib/format';
import { useApi } from '@/lib/use-api';
import { usePoll } from '@/lib/use-poll';
import { Badge, Button, Card, ErrorState, Loader, NavRow, Row } from '@/ui/components';
import { Picture } from '@/ui/form';
import { PublishCard } from '@/ui/publish-card';
import { Screen } from '@/ui/screen';
import { Text } from '@/ui/text';
import { space } from '@/ui/theme';

/** One university as it is now, what waits for approval, and its scholarships. */
export default function UniversityScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const { data: u, error, refreshing, reload, refresh } = useApi<University>(`/universities/${id}`);
  const seats = useApi<Allocation[]>(`/universities/${id}/allocations`);
  usePoll(reload, 60_000);
  if (!u) return error ? <ErrorState message={error.message} onRetry={reload} /> : <Loader />;
  const s = stateOf(u);
  const pics = [u.logoUrl, u.coverImageUrl, ...u.galleryUrls].filter((x): x is string => !!x);
  const editor = can(user, 'catalogue.edit');
  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <Stack.Screen options={{ title: u.shortName || 'University' }} />
      <Card title="University" right={<Badge label={s.label} tone={s.tone} />}>
        <Text style={{ fontSize: 20, fontWeight: '800', marginBottom: space.sm }}>{u.name}</Text>
        {pics.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginBottom: space.sm }}>
            {pics.map((x) => (
              <Picture key={x} url={x} label="Photo of the university" />
            ))}
          </View>
        ) : null}
        <Row label="Place" value={[u.address, u.city, u.state].filter(Boolean).join(', ') || '—'} />
        <Row label="Website" value={u.website ?? '—'} />
        <Row label="Line under the name" value={u.tagline ?? '—'} />
        <Row label="Accreditation" value={u.accreditations ?? '—'} />
        <Row label="Sports" value={u.sportsOffered.join(', ') || '—'} />
        <Row label="Facilities" value={u.facilities.join(', ') || '—'} last />
        {u.description ? <Text style={{ fontSize: 14.5, lineHeight: 21, marginTop: space.md }}>{u.description}</Text> : null}
      </Card>
      {u.contactName || u.contactEmail || u.contactPhone ? (
        <Card title="Our contact there">
          <Row label="Name" value={u.contactName ?? '—'} />
          <Row label="Email" value={u.contactEmail ?? '—'} />
          <Row label="Phone" value={u.contactPhone ? prettyPhone(u.contactPhone) : '—'} last />
        </Card>
      ) : null}
      <PublishCard kind="universities" item={u} onDone={reload} />
      {editor ? <Button title="Edit" variant="secondary" onPress={() => router.push({ pathname: '/catalogue/university/edit', params: { id } })} /> : null}
      {seats.data?.length ? (
        <Card title="Seats per year">
          {seats.data.map((x, i) => (
            <Row key={x.id} label={x.academicYear} value={`${x.totalSeats + x.rolledOverSeats} seats${x.status === 'CLOSED' ? ', closed' : ''}`} last={i === seats.data!.length - 1} />
          ))}
        </Card>
      ) : null}
      {u.agreements?.map((x) => (
        <Card key={x.id} title={x.title} right={<Badge label={statusLabel(x.status)} tone={statusTone(x.status)} />}>
          {x.referenceNo ? <Row label="Number" value={x.referenceNo} /> : null}
          <Row label="From" value={day(x.effectiveDate)} />
          <Row label="Until" value={x.expiresAt ? day(x.expiresAt) : 'No end date'} last />
          {x.documentId ? <Button title="Open the document" icon="document-text-outline" variant="secondary" style={{ marginTop: space.md }} onPress={() => router.push({ pathname: '/file', params: { doc: x.documentId!, title: x.title } })} /> : null}
        </Card>
      ))}
      <Card style={{ padding: 0 }}>
        {(u.programs ?? [])
          .filter((p) => p.status !== 'ARCHIVED')
          .map((p, i) => (
            <NavRow key={p.id} first={i === 0} title={p.name} sub={`${p.academicYear} · ${stateOf(p).label}`} onPress={() => router.push({ pathname: '/catalogue/scholarship/[id]', params: { id: p.id } })} />
          ))}
        {editor ? <NavRow first={!u.programs?.some((p) => p.status !== 'ARCHIVED')} title="Add a scholarship" icon="add-outline" onPress={() => router.push({ pathname: '/catalogue/scholarship/edit', params: { universityId: id } })} /> : null}
      </Card>
    </Screen>
  );
}
