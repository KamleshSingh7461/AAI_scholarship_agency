import { router } from 'expo-router';
import { View } from 'react-native';
import { can } from '@aci/contracts';
import { useAuth } from '@/auth/auth-context';
import { stateOf, type University } from '@/lib/catalogue';
import { useApi } from '@/lib/use-api';
import { usePoll } from '@/lib/use-poll';
import { Badge, Button, Card, ErrorState, Loader, Row } from '@/ui/components';
import { Picture } from '@/ui/form';
import { PublishCard } from '@/ui/publish-card';
import { Screen } from '@/ui/screen';
import { Text } from '@/ui/text';
import { space } from '@/ui/theme';

/** The page athletes and parents see, and what waits for approval. */
export default function PublicPage() {
  const { user } = useAuth();
  const { data: u, error, refreshing, reload, refresh } = useApi<University>(`/universities/${user?.universityId}`);
  usePoll(reload, 60_000);
  if (!u) return error ? <ErrorState message={error.message} onRetry={reload} /> : <Loader />;
  const s = stateOf(u);
  const pics = [u.logoUrl, u.coverImageUrl, ...u.galleryUrls].filter((x): x is string => !!x);
  const rows = (
    [
      ['Place', [u.address, u.city, u.state].filter(Boolean).join(', ')],
      ['Website', u.website],
      ['Founded in', u.establishedYear && String(u.establishedYear)],
      ['Accreditation', u.accreditations],
      ['Email', u.publicEmail],
      ['Phone', u.publicPhone],
      ['Sports', u.sportsOffered.join(', ')],
      ['Highlights', u.highlights.join('\n')],
      ['Facilities', u.facilities.join('\n')],
      ['Social media', Object.keys(u.socialLinks ?? {}).join(', ')],
    ] as const
  ).map(([label, value]) => ({ label, value: value || '—' }));
  return (
    <Screen refreshing={refreshing} onRefresh={() => void refresh()}>
      <PublishCard kind="universities" item={u} onDone={reload} />
      {can(user, 'universities.profile') ? <Button title="Edit your page" onPress={() => router.push('/catalogue/university/edit')} /> : null}
      <Card title={u.name} right={<Badge label={s.label === 'Public' ? 'On the website' : s.label} tone={s.tone} />}>
        {u.tagline ? <Text style={{ fontSize: 15, lineHeight: 22, marginBottom: space.md }}>{u.tagline}</Text> : null}
        {pics.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginBottom: space.sm }}>
            {pics.map((x) => (
              <Picture key={x} url={x} label="Photo of the university" />
            ))}
          </View>
        ) : null}
        {rows.map((r, i) => (
          <Row key={r.label} label={r.label} value={r.value} last={i === rows.length - 1} />
        ))}
        {u.description ? <Text style={{ fontSize: 14.5, lineHeight: 21, marginTop: space.md }}>{u.description}</Text> : null}
      </Card>
    </Screen>
  );
}
