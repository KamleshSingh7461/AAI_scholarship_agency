import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import type { ComponentProps, ReactNode } from 'react';
import { Platform, Pressable, ScrollView, Share, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@/auth/auth-context';
import { shortSport, sportIcon } from '@/home/sports';
import { absoluteApiUrl, PUBLIC_SITE_URL } from '@/lib/config';
import { date, daysUntil, money } from '@/lib/format';
import type { Application, CatalogProgram, Page, UniversityDetail } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { LimitPitch } from '@/membership/limit-pitch';
import { Button, ErrorState, Loader } from '@/ui/components';
import { Display, Eyebrow, Text } from '@/ui/text';
import { EligibilityPanel, HeartButton, ReminderButton } from '@/ui/shortlist-ui';
import { RoundIcon } from '@/ui/tab-header';
import { colors, fonts, shadow, space } from '@/ui/theme';
import { haptic } from '@/ui/toast';

type IconName = ComponentProps<typeof Ionicons>['name'];
const ENDED = ['REJECTED', 'UNIVERSITY_REJECTED', 'WITHDRAWN', 'EXPIRED'];
const PART_COLORS: Record<string, string> = { Tuition: colors.brand600, Room: '#2b4a86', Food: colors.accent600, Other: colors.amber };

export default function ProgrammeScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { status } = useAuth();
  const { data: p, error, loading, reload } = useApi<CatalogProgram>(id ? `/catalog/programs/${encodeURIComponent(id)}` : null);
  const uni = useApi<UniversityDetail>(p ? `/catalog/universities/${encodeURIComponent(p.university.slug)}` : null);
  const mine = useApi<Page<Application>>(status === 'authenticated' ? '/applications/mine' : null, { pageSize: 50 });
  const existing = mine.data?.items.find((a) => a.programId === id && !ENDED.includes(a.status));

  if (loading && !p) return <Loader />;
  if (error && !p) return <ErrorState message={error.message} onRetry={reload} />;
  if (!p) return null;

  const logo = absoluteApiUrl(p.university.logoUrl);
  const cover = absoluteApiUrl(uni.data?.coverImageUrl);
  const b = p.benefitsInr;
  const left = p.applicationClosesAt ? daysUntil(p.applicationClosesAt) : null;
  const place = [p.university.city, p.university.state].filter(Boolean).join(', ');
  const who = (bearer?: string) => (bearer === 'UNIVERSITY' ? 'University' : bearer === 'COMPANY' ? 'Alumni Connect India' : bearer === 'STUDENT' ? 'You' : null);
  const parts: [string, number, string | undefined][] = [
    ['Tuition', b.tuitionPerYear, p.bearers?.tuition],
    ['Room', b.roomPerYear, p.bearers?.room],
    ['Food', b.foodPerYear, p.bearers?.food],
    ['Other', b.otherPerYear, p.bearers?.other],
  ];
  const covered = parts.filter(([, v, bearer]) => v > 0 && bearer !== 'STUDENT');
  const notCovered = parts.filter(([, v, bearer]) => bearer === 'STUDENT' || v === 0).map(([l]) => l);
  const coverage = p.coverageType === 'FULL' ? 'Full tuition' : `${p.tuitionCoverageBps / 100}% tuition`;
  const openUni = () => router.push({ pathname: '/university/[slug]', params: { slug: p.university.slug } });

  return (
    <View style={{ flex: 1, backgroundColor: colors.paper }}>
      <Stack.Screen
        options={{
          title: '',
          headerTransparent: true,
          headerStyle: { backgroundColor: 'transparent' },
          headerRight: () => (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, marginRight: Platform.OS === 'web' ? 12 : 0 }}>
              <RoundIcon
                name="share-social-outline"
                label="Share this scholarship"
                onPress={() => {
                  haptic('tap');
                  void Share.share({
                    message: `${p.name} at ${p.university.name}: worth ${money(b.totalValue)} over ${p.durationYears} years. Free to apply${p.applicationClosesAt ? ` by ${date(p.applicationClosesAt)}` : ''}.
${PUBLIC_SITE_URL}/scholarships/${p.slug}`,
                  });
                }}
              />
              <HeartButton p={p} size={20} />
            </View>
          ),
        }}
      />
      <ScrollView contentContainerStyle={{ paddingBottom: space.xxl }} showsVerticalScrollIndicator={false}>
        {/* Hero: campus photo, university, programme name, status chips */}
        <View style={[st.hero, { paddingTop: insets.top + 70 }]}>
          {cover ? <Image source={cover} style={StyleSheet.absoluteFill} contentFit="cover" transition={300} /> : null}
          <LinearGradient colors={['rgba(13,12,11,0.55)', 'rgba(13,12,11,0.75)', '#0d0c0b']} locations={[0, 0.5, 1]} style={StyleSheet.absoluteFill} />
          <Pressable onPress={openUni} style={st.uniRow} accessibilityRole="link" accessibilityLabel={`About ${p.university.name}`}>
            <View style={st.logoBox}>{logo ? <Image source={logo} style={{ width: 34, height: 34 }} contentFit="contain" /> : <Ionicons name="school" size={20} color={colors.brand600} />}</View>
            <View style={{ flex: 1 }}>
              <Text style={st.uni} numberOfLines={1}>
                {p.university.name}
              </Text>
              {place ? <Text style={st.place}>{place}</Text> : null}
            </View>
            <Ionicons name="chevron-forward" size={16} color="rgba(255,253,248,0.7)" />
          </Pressable>
          <Display size={32} color={colors.chalk} style={{ marginTop: space.lg }}>
            {p.name}
          </Display>
          <View style={st.heroChips}>
            <HeroChip dot={p.isOpen ? colors.accent300 : colors.slate400} text={p.isOpen ? 'Open now' : 'Closed'} />
            <HeroChip text={`${p.durationYears}-year award`} />
            <HeroChip text={coverage} />
            <HeroChip text={`Intake ${p.academicYear}`} />
          </View>
        </View>

        <View style={st.body}>
          {/* Value card */}
          <View style={st.valueCard}>
            <View style={st.valueTop}>
              <View style={{ flex: 1 }}>
                <Eyebrow color={colors.brand600}>Total scholarship value</Eyebrow>
                <Display size={44} color={colors.ink} style={{ marginTop: 4 }}>
                  {money(b.totalValue)}
                </Display>
                <Text style={st.valueSub}>
                  {money(b.annualValue)} a year × {p.durationYears} years
                </Text>
              </View>
              <View style={st.medal}>
                <MaterialCommunityIcons name="medal" size={26} color={colors.ink} />
              </View>
            </View>
            {p.seatsTotal ? (
              <View style={{ marginTop: space.lg }}>
                <View style={st.meterHead}>
                  <Text style={st.meterLabel}>{p.seatsLeft ?? 0} of {p.seatsTotal} seats left</Text>
                  {left !== null && left >= 0 ? (
                    <View style={[st.deadline, left <= 14 && { backgroundColor: colors.brand50 }]}>
                      <Ionicons name="time-outline" size={12} color={left <= 14 ? colors.brand700 : '#8a5a00'} />
                      <Text style={[st.deadlineText, left <= 14 && { color: colors.brand700 }]}>{left === 0 ? 'Closes today' : `Closes in ${left} days`}</Text>
                    </View>
                  ) : null}
                </View>
                <View style={st.track}>
                  <View style={[st.fill, { width: `${Math.max(4, Math.round(((p.seatsLeft ?? 0) / p.seatsTotal) * 100))}%` }]} />
                </View>
              </View>
            ) : null}
            <View style={{ marginTop: space.md }}>
              <ReminderButton p={p} />
            </View>
          </View>

          {/* Quick facts */}
          <View style={st.facts}>
            <Fact icon="calendar-outline" label="Apply by" value={p.applicationClosesAt ? date(p.applicationClosesAt) : 'Open'} tint={['#fdf0cf', '#8a5a00']} />
            <Fact icon="hourglass-outline" label="Duration" value={`${p.durationYears} years`} tint={['#e6ecf7', '#2b4a86']} />
            <Fact icon="school-outline" label="Covers" value={coverage} tint={['#fde3e4', colors.brand700]} />
            <Fact icon="pricetag-outline" label="To apply" value={p.fee.totalInr > 0 ? money(p.fee.totalInr) : 'Free'} tint={['#e3f4e8', colors.accent700]} />
          </View>

          <EligibilityPanel p={p} />

          {/* What's covered */}
          <Section eyebrow="Every year" title="What's covered">
            <View style={st.card}>
              <View style={st.stack}>
                {covered.map(([label, v]) => (
                  <View key={label} style={{ flex: v, backgroundColor: PART_COLORS[label] }} />
                ))}
              </View>
              {covered.map(([label, v, bearer]) => (
                <View key={label} style={st.part}>
                  <View style={[st.swatch, { backgroundColor: PART_COLORS[label] }]} />
                  <View style={{ flex: 1 }}>
                    <Text style={st.partLabel}>{label}</Text>
                    {who(bearer) ? <Text style={st.partBy}>Paid by {who(bearer)}</Text> : null}
                  </View>
                  <Text style={st.partValue}>{money(v)}</Text>
                </View>
              ))}
              <View style={st.totalRow}>
                <Text style={st.totalLabel}>Total per year</Text>
                <Display size={26} color={colors.accent700}>
                  {money(b.annualValue)}
                </Display>
              </View>
              {notCovered.length ? <Text style={st.note}>Not included: {notCovered.join(', ').toLowerCase()}.</Text> : null}
              {p.otherCostsNote ? <Text style={st.note}>{p.otherCostsNote}</Text> : null}
            </View>
          </Section>

          {/* Who can apply */}
          <Section eyebrow="Eligibility" title="Who can apply">
            <View style={st.card}>
              {p.eligibilityCriteria ? <Text style={st.text}>{p.eligibilityCriteria}</Text> : null}
              <View style={st.reqRow}>
                {p.minAge || p.maxAge ? <Req icon="person-outline" text={`Age ${p.minAge ?? '—'}–${p.maxAge ?? '—'}`} /> : null}
                <Req icon="male-female-outline" text={p.genderEligibility && p.genderEligibility !== 'ANY' ? p.genderEligibility.charAt(0) + p.genderEligibility.slice(1).toLowerCase() : 'All genders'} />
                {p.courses.length ? <Req icon="book-outline" text={p.courses.join(' · ')} /> : null}
              </View>
              <Eyebrow style={{ marginTop: space.lg, marginBottom: space.sm }}>{p.eligibleSports.length ? `Eligible sports · ${p.eligibleSports.length}` : 'Eligible sports'}</Eyebrow>
              {p.eligibleSports.length ? (
                <View style={st.chips}>
                  {p.eligibleSports.map((s) => (
                    <View key={s} style={st.sport}>
                      <MaterialCommunityIcons name={sportIcon(s)} size={14} color={colors.ink} />
                      <Text style={st.sportText}>{shortSport(s)}</Text>
                    </View>
                  ))}
                </View>
              ) : (
                <Text style={st.text}>All sports</Text>
              )}
            </View>
          </Section>

          {/* How it works */}
          <Section eyebrow="From application to campus" title="How it works">
            <View style={st.card}>
              {[
                ['paper-plane-outline', 'Apply free', 'Send your athlete profile in a few taps.'],
                ['shield-checkmark-outline', 'We verify you', 'Our team checks your documents and recommends you.'],
                ['school-outline', 'University decides', `${p.university.shortName || p.university.name} makes the final selection.`],
                ['create-outline', 'Sign and start', `Pay the admin fee (${p.agencyFee.bps / 100}% + GST), sign, and you're in.`],
              ].map(([icon, title, sub], i, arr) => (
                <View key={title} style={st.step}>
                  <View style={st.stepRail}>
                    <View style={st.stepDot}>
                      <Ionicons name={icon as IconName} size={16} color={colors.chalk} />
                    </View>
                    {i < arr.length - 1 ? <View style={st.stepLine} /> : null}
                  </View>
                  <View style={{ flex: 1, paddingBottom: i < arr.length - 1 ? space.lg : 0 }}>
                    <Text style={st.stepTitle}>{title}</Text>
                    <Text style={st.stepSub}>{sub}</Text>
                  </View>
                </View>
              ))}
            </View>
          </Section>

          {!existing && p.isOpen ? <LimitPitch /> : null}

          {/* Fees */}
          <Section eyebrow="No surprises" title="What you pay">
            <View style={[st.card, st.payCard]}>
              <View style={st.payRow}>
                <Ionicons name="checkmark-circle" size={20} color={colors.accent600} />
                <Text style={st.payText}>Applying is {p.fee.totalInr > 0 ? money(p.fee.totalInr) : 'free'}</Text>
              </View>
              <View style={st.payRow}>
                <Ionicons name="checkmark-circle" size={20} color={colors.accent600} />
                <Text style={st.payText}>
                  Admin fee only if awarded{p.agencyFee.estimateInr > 0 ? `: about ${money(p.agencyFee.estimateInr)}` : ''} ({p.agencyFee.bps / 100}% + {p.agencyFee.taxBps / 100}% GST)
                </Text>
              </View>
              <View style={st.payRow}>
                <Ionicons name="checkmark-circle" size={20} color={colors.accent600} />
                <Text style={st.payText}>No scholarship, no fee</Text>
              </View>
            </View>
          </Section>

          {p.description ? (
            <Section eyebrow="Details" title="About this scholarship">
              <View style={st.card}>
                <Text style={st.text}>{p.description}</Text>
              </View>
            </Section>
          ) : null}

          <Pressable onPress={openUni} style={st.uniCard} accessibilityRole="link">
            <View style={st.logoBoxLg}>{logo ? <Image source={logo} style={{ width: 40, height: 40 }} contentFit="contain" /> : null}</View>
            <View style={{ flex: 1 }}>
              <Text style={st.uniCardTitle}>About {p.university.shortName || p.university.name}</Text>
              <Text style={st.partBy}>Campus, facilities, sports and other scholarships</Text>
            </View>
            <Ionicons name="arrow-forward" size={18} color={colors.brand600} />
          </Pressable>
        </View>
      </ScrollView>

      {/* Sticky action bar */}
      <View style={st.footer}>
        {existing ? (
          <Button title="View your application" icon="arrow-forward" variant="dark" onPress={() => router.push({ pathname: '/application/[id]', params: { id: existing.id } })} />
        ) : p.isOpen ? (
          <View style={st.footerRow}>
            <View>
              <Text style={st.footerValue}>{money(b.totalValue, 'INR', true)}</Text>
              <Text style={st.footerSub}>{p.fee.totalInr > 0 ? `${money(p.fee.totalInr)} to apply` : 'Free to apply'}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Button
                title={status !== 'authenticated' ? 'Log in to apply' : 'Apply now'}
                icon="arrow-forward"
                onPress={() => router.push(status === 'authenticated' ? { pathname: '/apply/[programId]', params: { programId: p.id } } : '/login')}
              />
            </View>
          </View>
        ) : (
          <Text style={st.closed}>Applications are closed for this scholarship.</Text>
        )}
      </View>
    </View>
  );
}

function HeroChip({ text, dot }: { text: string; dot?: string }) {
  return (
    <View style={st.heroChip}>
      {dot ? <View style={[st.heroDot, { backgroundColor: dot }]} /> : null}
      <Text style={st.heroChipText}>{text}</Text>
    </View>
  );
}

function Fact({ icon, label, value, tint }: { icon: IconName; label: string; value: string; tint: [string, string] }) {
  return (
    <View style={st.fact}>
      <View style={[st.factIcon, { backgroundColor: tint[0] }]}>
        <Ionicons name={icon} size={16} color={tint[1]} />
      </View>
      <Text style={st.factLabel}>{label}</Text>
      <Text style={st.factValue} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

function Req({ icon, text }: { icon: IconName; text: string }) {
  return (
    <View style={st.req}>
      <Ionicons name={icon} size={14} color={colors.brand600} />
      <Text style={st.reqText}>{text}</Text>
    </View>
  );
}

function Section({ eyebrow, title, children }: { eyebrow: string; title: string; children: ReactNode }) {
  return (
    <View>
      <Eyebrow color={colors.brand600}>{eyebrow}</Eyebrow>
      <Display size={24} style={{ marginTop: 4 }}>
        {title}
      </Display>
      <View style={st.rule} />
      {children}
    </View>
  );
}

const st = StyleSheet.create({
  hero: { backgroundColor: '#0d0c0b', paddingHorizontal: space.lg, paddingBottom: 64 },
  uniRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, alignSelf: 'flex-start', maxWidth: '100%', backgroundColor: 'rgba(255,253,248,0.1)', borderRadius: 999, paddingVertical: 6, paddingLeft: 6, paddingRight: 14, borderWidth: 1, borderColor: 'rgba(255,253,248,0.14)' },
  logoBox: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.chalk, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  uni: { fontSize: 14, fontFamily: fonts.extrabold, color: colors.chalk },
  place: { fontSize: 12, color: 'rgba(255,253,248,0.75)', marginTop: 1 },
  heroChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: space.md },
  heroChip: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(255,253,248,0.12)', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  heroDot: { width: 7, height: 7, borderRadius: 4 },
  heroChipText: { fontSize: 12, fontFamily: fonts.bold, color: colors.chalk },

  body: { paddingHorizontal: space.lg, marginTop: -44, gap: space.xl },
  valueCard: { backgroundColor: colors.chalk, borderRadius: 22, padding: space.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line, ...shadow },
  valueTop: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  valueSub: { fontSize: 13.5, color: colors.slate600, marginTop: 4, fontFamily: fonts.semibold },
  medal: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.gold, alignItems: 'center', justifyContent: 'center' },
  meterHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm, marginBottom: space.sm },
  meterLabel: { fontSize: 13, fontFamily: fonts.bold, color: colors.ink },
  deadline: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#fdf0cf', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 4 },
  deadlineText: { fontSize: 11.5, fontFamily: fonts.extrabold, color: '#8a5a00' },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.slate100, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4, backgroundColor: colors.accent600 },

  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: -space.sm },
  fact: { width: '48.5%', backgroundColor: colors.chalk, borderRadius: 16, padding: space.md, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  factIcon: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  factLabel: { fontSize: 11.5, color: colors.slate500, marginTop: space.sm, fontFamily: fonts.semibold },
  factValue: { fontSize: 15, fontFamily: fonts.extrabold, color: colors.ink, marginTop: 2 },

  rule: { width: 32, height: 4, borderRadius: 2, backgroundColor: colors.brand600, marginTop: space.sm, marginBottom: space.md },
  card: { backgroundColor: colors.chalk, borderRadius: 18, padding: space.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  stack: { flexDirection: 'row', height: 12, borderRadius: 6, overflow: 'hidden', gap: 2, marginBottom: space.md },
  part: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  swatch: { width: 12, height: 12, borderRadius: 3 },
  partLabel: { fontSize: 15, fontFamily: fonts.bold, color: colors.ink },
  partBy: { fontSize: 12.5, color: colors.slate500, marginTop: 1 },
  partValue: { fontSize: 15, fontFamily: fonts.extrabold, color: colors.ink },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', paddingTop: space.md },
  totalLabel: { fontSize: 14, fontFamily: fonts.extrabold, color: colors.ink, paddingBottom: 3 },
  note: { fontSize: 12.5, color: colors.slate500, marginTop: space.sm, lineHeight: 18 },
  text: { fontSize: 14.5, lineHeight: 21, color: colors.slate700 },

  reqRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: space.md },
  req: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: colors.brand50, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 },
  reqText: { fontSize: 12.5, fontFamily: fonts.bold, color: colors.brand700 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  sport: { flexDirection: 'row', alignItems: 'center', gap: 5, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.paper, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 },
  sportText: { fontSize: 12.5, fontFamily: fonts.semibold, color: colors.ink },

  step: { flexDirection: 'row', gap: space.md },
  stepRail: { alignItems: 'center' },
  stepDot: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.brand600, alignItems: 'center', justifyContent: 'center' },
  stepLine: { flex: 1, width: 2, backgroundColor: colors.brand100, marginVertical: 4 },
  stepTitle: { fontSize: 15, fontFamily: fonts.extrabold, color: colors.ink, marginTop: 5 },
  stepSub: { fontSize: 13, color: colors.slate600, marginTop: 2, lineHeight: 18 },

  payCard: { backgroundColor: colors.accent50, borderColor: 'rgba(22,145,60,0.2)', gap: space.md },
  payRow: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  payText: { flex: 1, fontSize: 14.5, fontFamily: fonts.semibold, color: colors.ink, lineHeight: 20 },

  uniCard: { flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: colors.chalk, borderRadius: 18, padding: space.md, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line, ...shadow },
  logoBoxLg: { width: 52, height: 52, borderRadius: 14, backgroundColor: colors.paper, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  uniCardTitle: { fontSize: 15, fontFamily: fonts.extrabold, color: colors.ink },

  footer: { paddingHorizontal: space.lg, paddingTop: space.md, paddingBottom: space.md, backgroundColor: colors.chalk, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  footerRow: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  footerValue: { fontSize: 20, fontFamily: fonts.black, color: colors.ink },
  footerSub: { fontSize: 11.5, color: colors.accent700, fontFamily: fonts.bold },
  closed: { textAlign: 'center', color: colors.slate600, fontSize: 14, paddingVertical: space.md },
});
