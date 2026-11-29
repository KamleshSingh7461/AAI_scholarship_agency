import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useAuth } from '@/auth/auth-context';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { absoluteApiUrl } from '@/lib/config';
import { date, money } from '@/lib/format';
import type { Application, CatalogProgram, Page } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { Badge, Button, Card, ErrorState, Loader, Row } from '@/ui/components';
import { colors, radius, space } from '@/ui/theme';

export default function ProgrammeScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { status } = useAuth();
  const { data: p, error, loading, reload } = useApi<CatalogProgram>(id ? `/catalog/programs/${encodeURIComponent(id)}` : null);
  const mine = useApi<Page<Application>>(status === 'authenticated' ? '/applications/mine' : null, { pageSize: 50 });
  const existing = mine.data?.items.find((a) => a.programId === id && !['REJECTED', 'UNIVERSITY_REJECTED', 'WITHDRAWN', 'EXPIRED'].includes(a.status));

  if (loading && !p) return <Loader />;
  if (error && !p) return <ErrorState message={error.message} onRetry={reload} />;
  if (!p) return null;

  const logo = absoluteApiUrl(p.university.logoUrl);
  const b = p.benefitsInr;
  const who = (bearer?: string) => (bearer === 'UNIVERSITY' ? 'university' : bearer === 'COMPANY' ? 'Alumni Connect India' : bearer === 'STUDENT' ? 'you' : null);
  const perYear: [string, number, string | undefined][] = (
    [
      ['Tuition', b.tuitionPerYear, p.bearers?.tuition],
      ['Room', b.roomPerYear, p.bearers?.room],
      ['Food', b.foodPerYear, p.bearers?.food],
      ['Other benefits', b.otherPerYear, p.bearers?.other],
    ] as [string, number, string | undefined][]
  ).filter(([, v]) => v > 0);
  const studentPays = (['tuition', 'room', 'food', 'other'] as const).filter((k) => p.bearers?.[k] === 'STUDENT').map((k) => k);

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
        {perYear.map(([label, v, bearer]) => (
          <Row key={label} label={`${label} per year${who(bearer) ? ` · paid by ${who(bearer)}` : ''}`} value={bearer === 'STUDENT' ? '—' : money(v)} />
        ))}
        <Row label="Per year" value={money(b.annualValue)} />
        <View style={st.total}>
          <Text style={st.totalLabel}>Total over {p.durationYears} years</Text>
          <Text style={st.totalValue}>{money(b.totalValue)}</Text>
        </View>
        {studentPays.length ? <Text style={st.note}>You pay for: {studentPays.join(', ')}.</Text> : null}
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

      {existing ? (
        <Button title={`View your application ${existing.applicationNo}`} onPress={() => router.push({ pathname: '/application/[id]', params: { id: existing.id } })} />
      ) : p.isOpen ? (
        <>
          <Button title={status === 'authenticated' ? 'Apply now' : 'Log in to apply'} onPress={() => router.push(status === 'authenticated' ? { pathname: '/apply/[programId]', params: { programId: p.id } } : '/login')} />
          <Text style={st.note}>Free to apply. You need a submitted athlete profile.</Text>
        </>
      ) : (
        <Text style={st.note}>Applications are closed for this scholarship.</Text>
      )}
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
