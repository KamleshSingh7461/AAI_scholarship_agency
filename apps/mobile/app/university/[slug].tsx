import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useState, type ComponentProps, type ReactNode } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { sportIcon, shortSport } from '@/home/sports';
import { absoluteApiUrl } from '@/lib/config';
import type { CatalogProgram, Page, UniversityDetail } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { ProgrammeCard } from '@/ui/cards';
import { UniversityMark } from '@/ui/crest';
import { Button, ErrorState, Loader } from '@/ui/components';
import { Reveal } from '@/ui/motion';
import { Display, Eyebrow, Text } from '@/ui/text';
import { colors, fonts, shadow, space } from '@/ui/theme';

type IconName = ComponentProps<typeof Ionicons>['name'];
const HERO_H = 340;
/** No campus photo: a shorter header, so the page does not open on an empty dark block. */
const HERO_SHORT = 230;

/** University profile: full-bleed photo hero, key facts, open scholarships, about, highlights, gallery, sports, contact. */
export default function UniversityScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const insets = useSafeAreaInsets();
  const router = useRouter();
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
  const place = [d.city, d.state].filter(Boolean).join(', ');
  const openCount = progs.length || d.openPrograms;

  return (
    <View style={{ flex: 1, backgroundColor: colors.paper }}>
      {/* Header floats over the photo: just the round back button. */}
      <Stack.Screen
        options={{
          title: '',
          headerTransparent: true,
          headerStyle: { backgroundColor: 'transparent' },
        }}
      />
      <ScrollView contentContainerStyle={{ paddingBottom: space.xxl }} showsVerticalScrollIndicator={false}>
        <View style={[st.hero, { height: (cover ? HERO_H : HERO_SHORT) + insets.top }]}>
          {cover ? <Image source={cover} style={StyleSheet.absoluteFill} contentFit="cover" transition={250} /> : null}
          <LinearGradient
            colors={['rgba(18,17,16,0.45)', 'rgba(18,17,16,0.1)', 'rgba(18,17,16,0.92)']}
            locations={[0, 0.35, 1]}
            style={StyleSheet.absoluteFill}
          />
          <View style={st.heroInner}>
            <View style={st.badges}>
              {d.featured ? (
                <View style={st.featured}>
                  <Ionicons name="star" size={10} color={colors.ink} />
                  <Text style={st.featuredText}>FEATURED PARTNER</Text>
                </View>
              ) : null}
              {openCount ? (
                <View style={st.open}>
                  <View style={st.dot} />
                  <Text style={st.openText}>{openCount} open</Text>
                </View>
              ) : null}
            </View>
            <View style={st.idRow}>
              {logo ? (
                <View style={st.logoBox}>
                  <Image source={logo} style={st.logo} contentFit="contain" />
                </View>
              ) : (
                <UniversityMark u={d} size={64} />
              )}
              <View style={{ flex: 1 }}>
                <Display size={30} color={colors.chalk}>
                  {d.name}
                </Display>
                {place ? (
                  <View style={st.placeRow}>
                    <Ionicons name="location" size={14} color={colors.gold} />
                    <Text style={st.placeText}>{place}</Text>
                  </View>
                ) : null}
              </View>
            </View>
          </View>
        </View>

        <View style={st.sheet}>
          {d.tagline ? (
            <View style={st.quote}>
              <Ionicons name="chatbox-ellipses-outline" size={18} color={colors.brand600} />
              <Text style={st.quoteText}>{d.tagline}</Text>
            </View>
          ) : null}

          <View style={st.facts}>
            {openCount ? (
              <Fact
                icon="trophy-outline"
                value={String(openCount)}
                label={openCount === 1 ? 'Scholarship' : 'Scholarships'}
                tint={['#fde3e4', colors.brand700]}
              />
            ) : (
              <Fact icon="paper-plane-outline" value="₹0" label="To apply" tint={['#fde3e4', colors.brand700]} />
            )}
            {d.sportsOffered.length ? (
              <Fact icon="basketball-outline" value={String(d.sportsOffered.length)} label="Sports" tint={['#e3f4e8', colors.accent700]} />
            ) : (
              <Fact icon="school-outline" value="100%" label="Fees, at most" tint={['#e3f4e8', colors.accent700]} />
            )}
            {d.establishedYear ? <Fact icon="calendar-outline" value={String(d.establishedYear)} label="Founded" tint={['#fdf0cf', '#8a5a00']} /> : null}
          </View>

          <Section eyebrow="Apply now" title={`Open scholarships${progs.length ? ` · ${progs.length}` : ''}`}>
            {programs.loading && !programs.data ? (
              <Text style={st.muted}>Loading…</Text>
            ) : progs.length ? (
              <View style={{ gap: space.lg }}>
                {progs.map((p, i) => (
                  <Reveal key={p.id} index={i}>
                    <ProgrammeCard p={p} hideUniversity />
                  </Reveal>
                ))}
              </View>
            ) : (
              <View style={st.applyBox}>
                <Text style={st.applyTitle}>No scholarship is listed here yet. You can still apply.</Text>
                <Text style={st.muted}>Our team checks your profile and asks {d.name} about a place for you. Free, and no ID documents needed now.</Text>
                <Button
                  title="Apply here, free"
                  icon="arrow-forward"
                  onPress={() => router.push({ pathname: '/apply-university/[slug]', params: { slug: d.slug } })}
                />
              </View>
            )}
          </Section>

          {d.description ? (
            <Section eyebrow="The university" title="About">
              <About text={d.description} />
            </Section>
          ) : null}

          {d.highlights?.length ? (
            <Section eyebrow="Why athletes choose it" title="Highlights">
              <View style={{ gap: space.sm }}>
                {d.highlights.map((h) => (
                  <View key={h} style={st.point}>
                    <View style={st.tick}>
                      <Ionicons name="checkmark" size={14} color={colors.chalk} />
                    </View>
                    <Text style={st.pointText}>{h}</Text>
                  </View>
                ))}
              </View>
            </Section>
          ) : null}

          {gallery.length ? (
            <Section eyebrow="Campus" title="Gallery" bleed>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{
                  gap: space.md,
                  paddingHorizontal: space.lg,
                }}
              >
                {gallery.map((g) => (
                  <Image key={g} source={g} style={st.photo} contentFit="cover" transition={200} />
                ))}
              </ScrollView>
            </Section>
          ) : null}

          {d.facilities?.length ? (
            <Section eyebrow="On campus" title="Facilities">
              <View style={st.grid}>
                {d.facilities.map((f) => (
                  <View key={f} style={st.facility}>
                    <Ionicons name="business-outline" size={16} color={colors.brand600} />
                    <Text style={st.facilityText}>{f}</Text>
                  </View>
                ))}
              </View>
            </Section>
          ) : null}

          {d.sportsOffered?.length ? (
            <Section eyebrow={`${d.sportsOffered.length} sports`} title="Sports offered">
              <View style={st.chips}>
                {d.sportsOffered.map((s) => (
                  <View key={s} style={st.chip}>
                    <MaterialCommunityIcons name={sportIcon(s)} size={14} color={colors.ink} />
                    <Text style={st.chipText}>{shortSport(s)}</Text>
                  </View>
                ))}
              </View>
            </Section>
          ) : null}

          {d.publicPhone || d.publicEmail || d.website || d.accreditations || d.address || d.establishedYear ? (
            <Section eyebrow="Get in touch" title="Contact">
              <View style={st.actions}>
                {d.publicPhone ? <Action icon="call" label="Call" onPress={() => Linking.openURL(`tel:${d.publicPhone!.replace(/\s/g, '')}`)} /> : null}
                {d.publicEmail ? <Action icon="mail" label="Email" onPress={() => Linking.openURL(`mailto:${d.publicEmail}`)} /> : null}
                {d.website ? <Action icon="globe-outline" label="Website" onPress={() => WebBrowser.openBrowserAsync(d.website!)} /> : null}
              </View>
              <View style={st.details}>
                {d.accreditations ? <Detail icon="ribbon-outline" label="Recognition" value={d.accreditations} /> : null}
                {d.address ? <Detail icon="map-outline" label="Address" value={d.address} /> : null}
                {d.establishedYear ? <Detail icon="time-outline" label="Established" value={String(d.establishedYear)} /> : null}
              </View>
            </Section>
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}

function Section({ eyebrow, title, children, bleed }: { eyebrow: string; title: string; children: ReactNode; bleed?: boolean }) {
  return (
    <View style={bleed ? { marginHorizontal: -space.lg } : undefined}>
      <View style={bleed ? { paddingHorizontal: space.lg } : undefined}>
        <Eyebrow color={colors.brand600}>{eyebrow}</Eyebrow>
        <Display size={26} style={{ marginTop: 4 }}>
          {title}
        </Display>
        <View style={st.rule} />
      </View>
      {children}
    </View>
  );
}

function About({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const paras = text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  const long = text.length > 320;
  const shown = long && !open ? [paras[0].length > 320 ? `${paras[0].slice(0, 300).trimEnd()}…` : paras[0]] : paras;
  return (
    <View style={st.card}>
      {shown.map((p, i) => (
        <Text key={i} style={[st.body, i > 0 && { marginTop: space.md }]}>
          {p}
        </Text>
      ))}
      {long ? (
        <Pressable onPress={() => setOpen((v) => !v)} style={st.more} accessibilityRole="button" hitSlop={6}>
          <Text style={st.moreText}>{open ? 'Show less' : 'Read more'}</Text>
          <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={14} color={colors.brand600} />
        </Pressable>
      ) : null}
    </View>
  );
}

function Fact({ icon, value, label, tint }: { icon: IconName; value: string; label: string; tint: [string, string] }) {
  return (
    <View style={[st.fact, { backgroundColor: tint[0] }]}>
      <Ionicons name={icon} size={16} color={tint[1]} />
      <Display size={24} style={{ marginTop: 6 }}>
        {value}
      </Display>
      <Text style={[st.factLabel, { color: tint[1] }]}>{label}</Text>
    </View>
  );
}

function Action({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [st.action, pressed && { opacity: 0.7 }]} accessibilityRole="button" accessibilityLabel={label}>
      <View style={st.actionIcon}>
        <Ionicons name={icon} size={18} color={colors.chalk} />
      </View>
      <Text style={st.actionText}>{label}</Text>
    </Pressable>
  );
}

function Detail({ icon, label, value }: { icon: IconName; label: string; value: string }) {
  return (
    <View style={st.detail}>
      <Ionicons name={icon} size={18} color={colors.slate500} />
      <View style={{ flex: 1 }}>
        <Eyebrow style={{ fontSize: 10 }}>{label}</Eyebrow>
        <Text style={st.detailText}>{value}</Text>
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  applyBox: {
    gap: space.md,
    backgroundColor: colors.chalk,
    borderRadius: 18,
    padding: space.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
  applyTitle: { fontSize: 16, fontFamily: fonts.extrabold, color: colors.ink, lineHeight: 21 },
  hero: { backgroundColor: colors.ink, justifyContent: 'flex-end' },
  heroInner: { padding: space.lg, paddingBottom: space.xl + 8, gap: space.md },
  badges: { flexDirection: 'row', gap: space.sm },
  featured: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.gold,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  featuredText: {
    fontSize: 10,
    fontFamily: fonts.extrabold,
    color: colors.ink,
    letterSpacing: 0.8,
  },
  open: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,253,248,0.16)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.accent300,
  },
  openText: { fontSize: 11.5, fontFamily: fonts.bold, color: colors.chalk },
  idRow: { flexDirection: 'row', alignItems: 'flex-end', gap: space.md },
  logoBox: {
    width: 68,
    height: 68,
    borderRadius: 18,
    backgroundColor: colors.chalk,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow,
  },
  logo: { width: 52, height: 52 },
  placeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 6,
  },
  placeText: {
    fontSize: 13.5,
    fontFamily: fonts.semibold,
    color: 'rgba(255,253,248,0.92)',
  },

  sheet: {
    marginTop: -22,
    backgroundColor: colors.paper,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: space.lg,
    paddingTop: space.xl,
    gap: space.xl + 4,
  },
  quote: {
    flexDirection: 'row',
    gap: space.md,
    alignItems: 'flex-start',
    backgroundColor: colors.chalk,
    borderRadius: 16,
    padding: space.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
  quoteText: {
    flex: 1,
    fontSize: 15.5,
    fontFamily: fonts.semibold,
    fontStyle: 'italic',
    color: colors.slate700,
    lineHeight: 22,
  },
  facts: { flexDirection: 'row', gap: space.sm, marginTop: -space.md },
  fact: { flex: 1, borderRadius: 14, padding: space.md },
  factLabel: { fontSize: 11.5, fontFamily: fonts.bold, marginTop: 2 },

  rule: {
    width: 32,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.brand600,
    marginTop: space.sm,
    marginBottom: space.lg,
  },
  muted: { fontSize: 14, color: colors.slate500 },
  card: {
    backgroundColor: colors.chalk,
    borderRadius: 16,
    padding: space.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
  body: { fontSize: 15, lineHeight: 23, color: colors.slate700 },
  more: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: space.md,
    alignSelf: 'flex-start',
  },
  moreText: { fontSize: 14, fontFamily: fonts.bold, color: colors.brand600 },

  point: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.md,
    backgroundColor: colors.chalk,
    borderRadius: 14,
    padding: space.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
  tick: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.accent600,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  pointText: {
    flex: 1,
    fontSize: 14.5,
    lineHeight: 21,
    color: colors.ink,
    fontFamily: fonts.medium,
  },

  photo: {
    width: 260,
    height: 170,
    borderRadius: 16,
    backgroundColor: colors.slate100,
  },

  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  facility: {
    width: '48.5%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    backgroundColor: colors.chalk,
    borderRadius: 12,
    padding: space.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
  facilityText: {
    flex: 1,
    fontSize: 13,
    fontFamily: fonts.semibold,
    color: colors.ink,
  },

  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.chalk,
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  chipText: { fontSize: 12.5, fontFamily: fonts.semibold, color: colors.ink },

  actions: { flexDirection: 'row', gap: space.sm },
  action: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.chalk,
    borderRadius: 14,
    paddingVertical: space.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
  actionIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.brand600,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionText: { fontSize: 13, fontFamily: fonts.bold, color: colors.ink },
  details: {
    marginTop: space.md,
    backgroundColor: colors.chalk,
    borderRadius: 16,
    paddingHorizontal: space.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
  detail: {
    flexDirection: 'row',
    gap: space.md,
    paddingVertical: space.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  detailText: { fontSize: 14, lineHeight: 20, color: colors.ink, marginTop: 2 },
});
