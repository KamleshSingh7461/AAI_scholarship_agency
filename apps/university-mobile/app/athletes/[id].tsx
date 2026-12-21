import { router, Stack, useLocalSearchParams } from 'expo-router';
import { day, docLabel, PROFILE_STATUS, type Dossier } from '@/lib/athletes';
import { prettyPhone } from '@/lib/chats';
import { statusLabel } from '@/lib/format';
import { useApi } from '@/lib/use-api';
import { Badge, Button, Card, EmptyState, ErrorState, Loader, NavRow, Row } from '@/ui/components';
import { ProfileCards } from '@/ui/profile-cards';
import { Screen } from '@/ui/screen';

/** The athlete as our team checked them: details, documents, sport and studies. */
export default function AthleteScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error, refreshing, reload, refresh } = useApi<Dossier>(`/athletes/${id}`);
  if (!data) return error ? <ErrorState message={error.message} onRetry={reload} /> : <Loader />;
  const p = data.profile;
  const name = [p.firstName, p.lastName].filter(Boolean).join(' ');
  // Photo and rejected files are not for the decision
  const docs = p.documents.filter((d) => d.type !== 'PROFILE_PHOTO' && d.verificationStatus !== 'REJECTED');
  return (
    <Screen refreshing={refreshing} onRefresh={() => void refresh()}>
      <Stack.Screen options={{ title: name || 'Athlete' }} />
      <Card title={p.athleteCode ?? 'Athlete'} right={<Badge label={PROFILE_STATUS[p.status]?.label ?? statusLabel(p.status)} tone={PROFILE_STATUS[p.status]?.tone} />}>
        <Row label="Name" value={name || '—'} />
        <Row label="Date of birth" value={`${day(p.dateOfBirth)}${data.completeness.isMinor ? ' (under 18)' : ''}`} />
        <Row label="Gender" value={statusLabel(p.gender)} />
        <Row label="Nationality" value={p.nationality ?? '—'} />
        {p.contactsShared === false ? (
          <>
            <Row label="City" value={[p.city, p.state].filter(Boolean).join(', ') || '—'} />
            {p.guardianName ? <Row label="Guardian" value={[p.guardianName, p.guardianRelation].filter(Boolean).join(', ')} /> : null}
            <Row label="Contact" value="Through Alumni Connect India until the scholarship is awarded" last />
          </>
        ) : (
          <>
            <Row label="Mobile" value={prettyPhone(p.phone)} />
            <Row label="Email" value={p.email ?? '—'} />
            <Row label="Address" value={[p.addressLine, p.city, p.state, p.zipCode, p.country].filter(Boolean).join(', ') || '—'} last={!p.guardianName} />
            {p.guardianName ? <Row label="Guardian" value={[p.guardianName, p.guardianRelation, p.guardianPhone, p.guardianEmail].filter(Boolean).join(', ')} last /> : null}
          </>
        )}
        {p.profilePhotoDocumentId ? <Button title="Look at the photo" icon="person-outline" variant="secondary" style={{ marginTop: 12 }} onPress={() => router.push({ pathname: '/file', params: { doc: p.profilePhotoDocumentId!, title: 'Profile photo' } })} /> : null}
      </Card>
      {docs.length ? (
        <Card style={{ padding: 0 }}>
          {docs.map((d, i) => (
            <NavRow key={d.id} first={i === 0} icon="document-text-outline" title={docLabel(d.type)} sub={d.verificationStatus === 'VERIFIED' ? 'Checked by Alumni Connect India' : 'Not checked yet'} onPress={() => router.push({ pathname: '/file', params: { doc: d.documentId, title: docLabel(d.type) } })} />
          ))}
        </Card>
      ) : (
        <EmptyState title="No documents" body="The athlete has not uploaded any." />
      )}
      <ProfileCards profile={p} />
    </Screen>
  );
}
