import { Stack, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { absoluteApiUrl, ATHLETE_PORTAL_URL } from '@/lib/config';
import { date, money } from '@/lib/format';
import type { CatalogProgram } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { Badge, Button, Card, ErrorState, Loader, Row } from '@/ui/components';
import { colors, radius, space } from '@/ui/theme';

export default function ProgrammeScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: p, error, loading, reload } = useApi<CatalogProgram>(id ? `/catalog/programs/${encodeURIComponent(id)}` : null);

  if (loading && !p) return <Loader />;
  if (error && !p) return <ErrorState message={error.message} onRetry={reload} />;
  if (!p) return null;

  const logo = absoluteApiUrl(p.university.logoUrl);
  const b = p.benefitsInr;
  const perYear: [string, number][] = (
    [
      ['Tuition', b.tuitionPerYear],
      ['Room', b.roomPerYear],
      ['Food', b.foodPerYear],
      ['Other benefits', b.otherPerYear],
    ] as [string, number][]
  ).filter(([, v]) => v > 0);

  return (
    <ScrollView contentContainerStyle={st.wrap}>
      <Stack.Screen options={{ title: p.university.shortName || p.university.name }} />
      <View style={st.head}>
        {logo ? <Image source={{ uri: logo }} style={st.logo} resizeMode="contain" /> : null}
        <View style={{ flex: 1 }}>
          <Text style={st.uni}>{p.university.name}</Text>
          <Text style={st.place}>{[p.university.city, p.university.state].filter(Boolean).join(', ')}</Text>
        </View>
      </View>
      <Text style={st.title}>{p.name}</Text>
      <View style={{ flexDirection: 'row', gap: space.sm, marginTop: space.sm }}>
        <Badge label={p.isOpen ? 'Open' : 'Closed'} tone={p.isOpen ? 'green' : 'gray'} />
        <Badge label={`${p.academicYear} intake`} tone="blue" />
      </View>
      {p.description ? <Text style={st.body}>{p.description}</Text> : null}

      <Card title="What it is worth">
        {perYear.map(([label, v]) => (
          <Row key={label} label={`${label} per year`} value={money(v)} />
        ))}
        <Row label="Per year" value={money(b.annualValue)} />
        <View style={st.total}>
          <Text style={st.totalLabel}>Total over {p.durationYears} years</Text>
          <Text style={st.totalValue}>{money(b.totalValue)}</Text>
        </View>
        {p.otherCostsNote ? <Text style={st.note}>{p.otherCostsNote}</Text> : null}
      </Card>

      <Card title="Who can apply">
        {p.eligibilityCriteria ? <Text style={st.bodyTight}>{p.eligibilityCriteria}</Text> : null}
        {p.minAge || p.maxAge ? <Row label="Age" value={`${p.minAge ?? '—'} to ${p.maxAge ?? '—'} years`} /> : null}
        {p.courses.length ? <Row label="Courses" value={p.courses.join(', ')} /> : null}
        <Row label="Sports" value={p.eligibleSports.length ? `${p.eligibleSports.length} sports` : 'All sports'} />
        {p.applicationClosesAt ? <Row label="Apply by" value={date(p.applicationClosesAt)} /> : null}
        {p.seatsLeft !== null ? <Row label="Seats left" value={`${p.seatsLeft} of ${p.seatsTotal ?? '—'}`} /> : null}
      </Card>

      <Card title="Fees">
        <Row label="Application fee" value={p.fee.totalInr > 0 ? money(p.fee.totalInr) : 'None'} />
        <Row
          label={`Service fee (${p.agencyFee.bps / 100}% + ${p.agencyFee.taxBps / 100}% GST)`}
          value={p.agencyFee.estimateInr > 0 ? `about ${money(p.agencyFee.estimateInr)}` : 'None'}
        />
        <Text style={st.note}>The service fee is due only after the university approves you.</Text>
      </Card>

      {p.isOpen ? (
        <Button title="Apply on the athlete portal" onPress={() => WebBrowser.openBrowserAsync(`${ATHLETE_PORTAL_URL}/programs/${p.id}`)} />
      ) : null}
      <Text style={st.note}>Applying in the app is coming soon. For now the button opens the athlete portal in your browser.</Text>
    </ScrollView>
  );
}

const st = StyleSheet.create({
  wrap: { padding: space.lg, gap: space.lg, paddingBottom: space.xxl },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  logo: { width: 52, height: 52, borderRadius: radius.sm, backgroundColor: colors.white },
  uni: { fontSize: 15, fontWeight: '700', color: colors.ink },
  place: { fontSize: 13, color: colors.slate500 },
  title: { fontSize: 26, fontWeight: '800', color: colors.ink, lineHeight: 32 },
  body: { fontSize: 15, lineHeight: 22, color: colors.slate700 },
  bodyTight: { fontSize: 14, lineHeight: 20, color: colors.slate700, marginBottom: space.sm },
  total: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', borderTopWidth: 2, borderTopColor: colors.ink, marginTop: space.sm, paddingTop: space.md },
  totalLabel: { fontWeight: '700', color: colors.ink },
  totalValue: { fontSize: 22, fontWeight: '800', color: colors.accent700 },
  note: { fontSize: 13, color: colors.slate500, marginTop: space.sm, lineHeight: 18 },
});
