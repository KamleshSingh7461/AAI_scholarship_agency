import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Pressable, ScrollView, Share, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@/auth/auth-context';
import { absoluteApiUrl, PUBLIC_SITE_URL } from '@/lib/config';
import { date, money } from '@/lib/format';
import type { Application, CatalogProgram, Page } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { Chip, SeatsMeter } from '@/ui/cards';
import { Button, Card, ErrorState, Loader, Row } from '@/ui/components';
import { Display, Eyebrow, Text } from '@/ui/text';
import { EligibilityPanel, HeartButton, ReminderButton } from '@/ui/shortlist-ui';
import { colors, radius, shadow, space } from '@/ui/theme';
import { haptic } from '@/ui/toast';

const ENDED = ['REJECTED', 'UNIVERSITY_REJECTED', 'WITHDRAWN', 'EXPIRED'];

export default function ProgrammeScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { status } = useAuth();
  const { data: p, error, loading, reload } = useApi<CatalogProgram>(id ? `/catalog/programs/${encodeURIComponent(id)}` : null);
  const mine = useApi<Page<Application>>(status === 'authenticated' ? '/applications/mine' : null, { pageSize: 50 });
  const existing = mine.data?.items.find((a) => a.programId === id && !ENDED.includes(a.status));

  if (loading && !p) return <Loader />;
  if (error && !p) return <ErrorState message={error.message} onRetry={reload} />;
  if (!p) return null;

  const logo = absoluteApiUrl(p.university.logoUrl);
  const b = p.benefitsInr;
  const who = (bearer?: string) => (bearer === 'UNIVERSITY' ? 'University' : bearer === 'COMPANY' ? 'Alumni Connect India' : bearer === 'STUDENT' ? 'You' : null);
  const parts: [string, number, string | undefined][] = [
    ['Tuition', b.tuitionPerYear, p.bearers?.tuition],
    ['Room', b.roomPerYear, p.bearers?.room],
    ['Food', b.foodPerYear, p.bearers?.food],
    ['Other', b.otherPerYear, p.bearers?.other],
  ];
  const shown = parts.filter(([, v, bearer]) => v > 0 || bearer === 'STUDENT');

  return (
    <View style={{ flex: 1, backgroundColor: colors.paper }}>
      <Stack.Screen
        options={{
          title: p.university.shortName || p.university.name,
          headerRight: () => (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
              <Pressable
                onPress={() => {
                  haptic('tap');
                  void Share.share({
                    message: `${p.name} at ${p.university.name}: worth ${money(b.totalValue)} over ${p.durationYears} years. Free to apply${p.applicationClosesAt ? ` by ${date(p.applicationClosesAt)}` : ''}.
${PUBLIC_SITE_URL}/scholarships/${p.slug}`,
                  });
                }}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="Share this scholarship"
                style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}
              >
                <Ionicons name="share-outline" size={22} color={colors.ink} />
              </Pressable>
              <HeartButton p={p} size={20} />
            </View>
          ),
        }}
      />
      <ScrollView contentContainerStyle={st.wrap}>
        <Pressable
          style={st.uniRow}
          onPress={() => router.push({ pathname: '/university/[slug]', params: { slug: p.university.slug } })}
          accessibilityRole="link"
          accessibilityLabel={`About ${p.university.name}`}
        >
          {logo ? <Image source={logo} style={st.logo} contentFit="contain" transition={200} /> : null}
          <View style={{ flex: 1 }}>
            <Text style={st.uni}>{p.university.name}</Text>
            <Text style={st.place}>{[p.university.city, p.university.state].filter(Boolean).join(', ')}</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.slate400} />
        </Pressable>

        <Display size={40}>{p.name}</Display>
        <View style={st.chips}>
          <Chip text={`${p.durationYears}-year award`} dark />
          <Chip text={`Intake ${p.academicYear}`} />
          <Chip text={p.coverageType === 'FULL' ? 'Full tuition' : `${p.tuitionCoverageBps / 100}% tuition`} />
          <Chip text={p.isOpen ? 'Open' : 'Closed'} />
        </View>
        <EligibilityPanel p={p} />
        {p.description ? <Text style={st.body}>{p.description}</Text> : null}

        {/* Race bib: the headline number. */}
        <View style={st.bib}>
          <View style={st.band}>
            <Eyebrow color="rgba(255,253,248,0.8)">Total scholarship value</Eyebrow>
            <Display size={50} color={colors.chalk} style={{ marginTop: space.sm }}>
              {money(b.totalValue)}
            </Display>
            <Text style={st.bandSub}>
              {money(b.annualValue)} × {p.durationYears} years
            </Text>
          </View>
          <View style={st.stub}>
            <SeatsMeter left={p.seatsLeft} total={p.seatsTotal} />
            {p.applicationClosesAt ? <Eyebrow color={colors.ink}>Apply by {date(p.applicationClosesAt)}</Eyebrow> : null}
            <ReminderButton p={p} />
          </View>
        </View>

        <Card title="Benefits per year">
          {shown.map(([label, v, bearer], i) => (
            <View key={label} style={[st.benefit, i > 0 && st.benefitRule]}>
              <View style={{ flex: 1 }}>
                <Text style={[st.benefitLabel, bearer === 'STUDENT' && { color: colors.slate500 }]}>{label}</Text>
                {who(bearer) ? <Text style={st.paidBy}>Paid by {who(bearer)}</Text> : null}
              </View>
              <Text style={[st.benefitValue, bearer === 'STUDENT' && { color: colors.slate400 }]}>{bearer === 'STUDENT' ? '—' : money(v)}</Text>
            </View>
          ))}
          <View style={st.total}>
            <Text style={st.totalLabel}>Total per year</Text>
            <Display size={30} color={colors.accent700}>
              {money(b.annualValue)}
            </Display>
          </View>
          {p.otherCostsNote ? <Text style={st.note}>{p.otherCostsNote}</Text> : null}
        </Card>

        <Card title="Who can apply">
          {p.eligibilityCriteria ? <Text style={st.bodyTight}>{p.eligibilityCriteria}</Text> : null}
          {p.minAge || p.maxAge ? <Row label="Age" value={`${p.minAge ?? '—'} to ${p.maxAge ?? '—'} years`} /> : null}
          {p.genderEligibility && p.genderEligibility !== 'ANY' ? <Row label="Open to" value={p.genderEligibility.toLowerCase().replace(/^\w/, (c) => c.toUpperCase())} /> : null}
          {p.courses.length ? <Row label="Courses" value={p.courses.join(', ')} last={!p.eligibleSports.length} /> : null}
          {p.eligibleSports.length ? (
            <View style={{ marginTop: space.md, gap: space.sm }}>
              <Eyebrow>Eligible sports · {p.eligibleSports.length}</Eyebrow>
              <View style={st.chips}>
                {p.eligibleSports.map((s) => (
                  <Chip key={s} text={s} />
                ))}
              </View>
            </View>
          ) : (
            <Row label="Sports" value="All sports" last />
          )}
        </Card>

        <Card title="What you pay">
          <Row label="To apply" value={p.fee.totalInr > 0 ? money(p.fee.totalInr) : 'Free'} />
          <Row label={`Admin fee, only if awarded (${p.agencyFee.bps / 100}% + ${p.agencyFee.taxBps / 100}% GST)`} value={p.agencyFee.estimateInr > 0 ? `≈ ${money(p.agencyFee.estimateInr)}` : 'None'} last />
          <Text style={st.note}>No scholarship, no fee. The admin fee is paid once, after the university approves you.</Text>
        </Card>
      </ScrollView>

      <View style={[st.footer, { paddingBottom: insets.bottom + space.md }]}>
        {existing ? (
          <Button title={`View your application`} icon="arrow-forward" variant="dark" onPress={() => router.push({ pathname: '/application/[id]', params: { id: existing.id } })} />
        ) : p.isOpen ? (
          <Button
            title={status !== 'authenticated' ? 'Log in to apply' : p.fee.totalInr > 0 ? 'Apply now' : 'Apply now, it is free'}
            icon="arrow-forward"
            onPress={() => router.push(status === 'authenticated' ? { pathname: '/apply/[programId]', params: { programId: p.id } } : '/login')}
          />
        ) : (
          <Text style={st.closed}>Applications are closed for this scholarship.</Text>
        )}
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  wrap: { padding: space.lg, gap: space.lg, paddingBottom: space.xxl },
  uniRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingBottom: space.md, borderBottomWidth: 2, borderBottomColor: colors.ink },
  logo: { width: 44, height: 44, borderRadius: radius.sm, backgroundColor: colors.chalk },
  uni: { fontSize: 15, fontWeight: '700', color: colors.ink },
  place: { fontSize: 13, color: colors.slate500, marginTop: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  body: { fontSize: 15.5, lineHeight: 23, color: colors.slate700 },
  bodyTight: { fontSize: 14.5, lineHeight: 21, color: colors.slate700, marginBottom: space.sm },
  bib: { backgroundColor: colors.chalk, borderRadius: radius.lg, overflow: 'hidden', ...shadow },
  band: { backgroundColor: colors.brand600, padding: space.xl },
  bandSub: { color: 'rgba(255,253,248,0.85)', fontSize: 14, marginTop: 6 },
  stub: { padding: space.lg, gap: space.md, borderTopWidth: 1.5, borderTopColor: 'rgba(18,17,16,0.18)', borderStyle: 'dashed' },
  benefit: { flexDirection: 'row', alignItems: 'center', paddingVertical: space.md, gap: space.md },
  benefitRule: { borderTopWidth: 1, borderTopColor: 'rgba(18,17,16,0.12)', borderStyle: 'dashed' },
  benefitLabel: { fontSize: 15, fontWeight: '700', color: colors.ink },
  paidBy: { fontSize: 12.5, color: colors.slate500, marginTop: 2 },
  benefitValue: { fontSize: 15, fontWeight: '800', color: colors.ink },
  total: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', borderTopWidth: 2, borderTopColor: colors.ink, paddingTop: space.md },
  totalLabel: { fontSize: 15, fontWeight: '800', color: colors.ink, paddingBottom: 4 },
  note: { fontSize: 13, color: colors.slate500, marginTop: space.md, lineHeight: 19 },
  footer: { paddingHorizontal: space.lg, paddingTop: space.md, backgroundColor: colors.chalk, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  closed: { textAlign: 'center', color: colors.slate600, fontSize: 14, paddingVertical: space.md },
});
