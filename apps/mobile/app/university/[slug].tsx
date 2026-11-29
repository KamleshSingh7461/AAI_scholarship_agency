import { Stack, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { Image, Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Display, Eyebrow, Text } from '@/ui/text';
import { absoluteApiUrl } from '@/lib/config';
import type { CatalogProgram, Page, UniversityDetail } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { ProgrammeCard } from '@/ui/cards';
import { Card, ErrorState, Loader, Row } from '@/ui/components';
import { colors, radius, space } from '@/ui/theme';

export default function UniversityScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const u = useApi<UniversityDetail>(slug ? `/catalog/universities/${encodeURIComponent(slug)}` : null);
  const programs = useApi<Page<CatalogProgram>>(slug ? '/catalog/programs' : null, { university: slug, pageSize: 50 });

  if (u.loading && !u.data) return <Loader />;
  if (u.error && !u.data) return <ErrorState message={u.error.message} onRetry={u.reload} />;
  const d = u.data;
  if (!d) return null;
  const cover = absoluteApiUrl(d.coverImageUrl);
  const logo = absoluteApiUrl(d.logoUrl);
  const gallery = (d.galleryUrls ?? []).map(absoluteApiUrl).filter((x): x is string => !!x);
  const progs = programs.data?.items ?? [];

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: space.xxl }}>
      <Stack.Screen options={{ title: d.shortName || d.name }} />
      {cover ? <Image source={{ uri: cover }} style={st.cover} resizeMode="cover" accessibilityIgnoresInvertColors /> : null}
      <View style={st.wrap}>
        <View style={st.head}>
          {logo ? <Image source={{ uri: logo }} style={st.logo} resizeMode="contain" /> : null}
          <View style={{ flex: 1 }}>
            <Display size={30}>{d.name}</Display>
            <Text style={st.place}>{[d.city, d.state].filter(Boolean).join(', ')}</Text>
          </View>
        </View>
        {d.tagline ? <Text style={st.tagline}>{d.tagline}</Text> : null}

        <Eyebrow color={colors.brand600} style={{ marginTop: space.sm }}>
          Open scholarships{progs.length ? ` · ${progs.length}` : ''}
        </Eyebrow>
        {programs.loading && !programs.data ? (
          <Text style={st.muted}>Loading…</Text>
        ) : progs.length ? (
          progs.map((p) => <ProgrammeCard key={p.id} p={p} hideUniversity />)
        ) : (
          <Text style={st.muted}>No scholarships are open at this university right now.</Text>
        )}

        {d.description ? (
          <Card title="About">
            {d.description.split(/\n\s*\n/).map((para, i) => (
              <Text key={i} style={[st.body, i > 0 && { marginTop: space.md }]}>
                {para.trim()}
              </Text>
            ))}
          </Card>
        ) : null}

        {d.highlights?.length ? (
          <Card title="Highlights">
            {d.highlights.map((h) => (
              <Text key={h} style={st.bullet}>
                • {h}
              </Text>
            ))}
          </Card>
        ) : null}

        {gallery.length ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
            {gallery.map((g) => (
              <Image key={g} source={{ uri: g }} style={st.photo} resizeMode="cover" />
            ))}
          </ScrollView>
        ) : null}

        {d.facilities?.length ? (
          <Card title="Facilities">
            {d.facilities.map((h) => (
              <Text key={h} style={st.bullet}>
                • {h}
              </Text>
            ))}
          </Card>
        ) : null}

        {d.sportsOffered?.length ? (
          <Card title={`Sports · ${d.sportsOffered.length}`}>
            <View style={st.chips}>
              {d.sportsOffered.map((s) => (
                <View key={s} style={st.chip}>
                  <Text style={st.chipText}>{s}</Text>
                </View>
              ))}
            </View>
          </Card>
        ) : null}

        <Card title="Details">
          {d.establishedYear ? <Row label="Established" value={String(d.establishedYear)} /> : null}
          {d.accreditations ? <Row label="Recognition" value={d.accreditations} /> : null}
          {d.address ? <Row label="Address" value={d.address} /> : null}
          {d.publicPhone ? <LinkRow label="Phone" value={d.publicPhone} onPress={() => Linking.openURL(`tel:${d.publicPhone!.replace(/\s/g, '')}`)} /> : null}
          {d.publicEmail ? <LinkRow label="Email" value={d.publicEmail} onPress={() => Linking.openURL(`mailto:${d.publicEmail}`)} /> : null}
          {d.website ? <LinkRow label="Website" value={d.website.replace(/^https?:\/\//, '')} onPress={() => WebBrowser.openBrowserAsync(d.website!)} /> : null}
        </Card>
      </View>
    </ScrollView>
  );
}

function LinkRow({ label, value, onPress }: { label: string; value: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="link" hitSlop={4}>
      <Row label={label} value={<Text style={st.link}>{value}</Text>} />
    </Pressable>
  );
}

const st = StyleSheet.create({
  cover: { width: '100%', height: 200, backgroundColor: colors.slate100 },
  wrap: { padding: space.lg, gap: space.lg },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  logo: { width: 56, height: 56, borderRadius: radius.sm, backgroundColor: colors.white },
  name: { fontSize: 22, fontWeight: '800', color: colors.ink },
  place: { fontSize: 13, color: colors.slate500 },
  tagline: { fontSize: 15, color: colors.slate600, fontStyle: 'italic' },
  h2: { fontSize: 13, fontWeight: '800', letterSpacing: 0.8, textTransform: 'uppercase', color: colors.slate500, marginTop: space.sm },
  muted: { fontSize: 14, color: colors.slate500 },
  body: { fontSize: 15, lineHeight: 22, color: colors.slate700 },
  bullet: { fontSize: 14, lineHeight: 21, color: colors.slate700, marginBottom: 4 },
  photo: { width: 240, height: 150, borderRadius: radius.md, backgroundColor: colors.slate100 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chip: { borderRadius: 999, backgroundColor: colors.slate100, paddingHorizontal: 10, paddingVertical: 5 },
  chipText: { fontSize: 12, color: colors.slate700, fontWeight: '600' },
  link: { fontSize: 14, fontWeight: '600', color: colors.brand700, textAlign: 'right', flexShrink: 1 },
});
