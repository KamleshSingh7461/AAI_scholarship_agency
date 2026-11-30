/**
 * Building blocks for the app-first Home (quick-commerce style: pinned search, offer banners, colourful category grid,
 * product-style rails with an action button, a floating next-step bar). Brand fonts and colours from theme.ts.
 */
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter, type Href } from 'expo-router';
import { useEffect, useRef, useState, type ComponentProps, type ComponentRef, type ReactNode } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import Animated, { FadeInDown, FadeOutUp } from 'react-native-reanimated';
import { Float, SlowZoom, Stripes, Sweep, Twinkle } from './art';
import { absoluteApiUrl } from '@/lib/config';
import { daysUntil, money } from '@/lib/format';
import type { CatalogProgram, CatalogUniversity } from '@/lib/types';
import { PressableScale } from '@/ui/motion';
import { HeartButton } from '@/ui/shortlist-ui';
import { Display, Text } from '@/ui/text';
import { colors, fonts, space } from '@/ui/theme';
import { shortSport, sportIcon } from './sports';

type Ion = ComponentProps<typeof Ionicons>['name'];
type Mci = ComponentProps<typeof MaterialCommunityIcons>['name'];

/** Pastel tile + icon colour pairs for the sport grid (cycled). */
export const TINTS: [string, string][] = [
  ['#fde3e4', '#ae1c23'],
  ['#e3efdf', '#147333'],
  ['#fdf0cf', '#8a5a00'],
  ['#e2e8f0', '#1e2540'],
  ['#ece6f5', '#4c1d95'],
  ['#dff3f1', '#0f5f58'],
  ['#fbe4f0', '#9d174d'],
  ['#f8ecd4', '#7a4b00'],
];

// ---------------------------------------------------------------------------------------------- section header
export function SectionTitle({ title, sub, more }: { title: string; sub?: string; more?: { label?: string; onPress: () => void } }) {
  return (
    <View style={st.secHead}>
      <View style={{ flex: 1 }}>
        <Text style={st.secTitle}>{title}</Text>
        {sub ? <Text style={st.secSub}>{sub}</Text> : null}
      </View>
      {more ? (
        <PressableScale onPress={more.onPress} hitSlop={10} style={st.secMore} accessibilityRole="link" scaleTo={0.94}>
          <Text style={st.secMoreText}>{more.label ?? 'See all'}</Text>
          <Ionicons name="chevron-forward" size={14} color={colors.brand600} />
        </PressableScale>
      ) : null}
    </View>
  );
}

// ---------------------------------------------------------------------------------------------- pinned search
/** Search bar with a rotating hint ("Search “Kabaddi”"), like quick-commerce apps. Opens the Scholarships search. */
export function SearchPill({ hints, onPress }: { hints: string[]; onPress: () => void }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (hints.length < 2) return;
    const t = setInterval(() => setI((n) => (n + 1) % hints.length), 2400);
    return () => clearInterval(t);
  }, [hints.length]);
  const hint = hints[i % Math.max(hints.length, 1)] ?? 'scholarships';
  return (
    <PressableScale onPress={onPress} style={st.search} scaleTo={0.985} accessibilityRole="search" accessibilityLabel="Search scholarships and universities">
      <Ionicons name="search" size={20} color={colors.ink} />
      <Text style={st.searchFixed}>Search</Text>
      <View style={{ flex: 1, height: 22, overflow: 'hidden' }}>
        <Animated.View key={hint} entering={FadeInDown.duration(260)} exiting={FadeOutUp.duration(200)}>
          <Text style={st.searchHint} numberOfLines={1}>
            “{hint}”
          </Text>
        </Animated.View>
      </View>
      <View style={st.searchDivider} />
      <Ionicons name="options-outline" size={20} color={colors.slate500} />
    </PressableScale>
  );
}

// ---------------------------------------------------------------------------------------------- banners
export interface Banner {
  key: string;
  eyebrow: string;
  title: string;
  sub?: string;
  cta: string;
  gradient: [string, string];
  icon: Mci;
  href: Href;
  /** Campus photo behind the text (faded into the banner colour from the left). */
  image?: string | null;
  /** University logo shown in a chalk chip. */
  logo?: string | null;
}

/** Auto-advancing offer banners with page dots. Pauses for a while after the user swipes. */
export function Banners({ items }: { items: Banner[] }) {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const w = Math.min(width - space.lg * 2 - (items.length > 1 ? 26 : 0), 540);
  const gap = space.md;
  const ref = useRef<ComponentRef<typeof ScrollView>>(null);
  const [page, setPage] = useState(0);
  const pausedUntil = useRef(0);

  useEffect(() => {
    if (items.length < 2) return;
    const t = setInterval(() => {
      if (Date.now() < pausedUntil.current) return;
      setPage((p) => {
        const next = (p + 1) % items.length;
        ref.current?.scrollTo({ x: next * (w + gap), animated: true });
        return next;
      });
    }, 4500);
    return () => clearInterval(t);
  }, [items.length, w, gap]);

  const onEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => setPage(Math.round(e.nativeEvent.contentOffset.x / (w + gap)));
  if (!items.length) return null;
  return (
    <View>
      <ScrollView
        ref={ref}
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={w + gap}
        decelerationRate="fast"
        disableIntervalMomentum
        onScrollBeginDrag={() => (pausedUntil.current = Date.now() + 9000)}
        onMomentumScrollEnd={onEnd}
        contentContainerStyle={{ paddingHorizontal: space.lg, gap }}
      >
        {items.map((b, i) => (
          <PressableScale key={b.key} onPress={() => router.push(b.href)} style={{ width: w }} scaleTo={0.98} accessibilityRole="button" accessibilityLabel={`${b.title}. ${b.cta}`}>
            <LinearGradient colors={b.gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={st.banner}>
              {b.image ? (
                <>
                  <SlowZoom style={st.bannerPhoto}>
                    <Image source={b.image} style={StyleSheet.absoluteFill} contentFit="cover" transition={300} />
                  </SlowZoom>
                  <LinearGradient
                    colors={[b.gradient[1], `${b.gradient[1]}f0`, `${b.gradient[0]}99`, `${b.gradient[0]}10`]}
                    locations={[0, 0.38, 0.68, 1]}
                    start={{ x: 0, y: 0.5 }}
                    end={{ x: 1, y: 0.5 }}
                    style={StyleSheet.absoluteFill}
                    pointerEvents="none"
                  />
                </>
              ) : (
                <>
                  <View style={[st.ring, { width: 220, height: 220, right: -70, top: -80 }]} />
                  <View style={[st.ring, { width: 140, height: 140, right: -20, bottom: -70 }]} />
                  <LinearGradient colors={['rgba(255,255,255,0.18)', 'rgba(255,255,255,0)']} start={{ x: 0, y: 0 }} end={{ x: 0.6, y: 0.6 }} style={StyleSheet.absoluteFill} pointerEvents="none" />
                  <Stripes />
                  <Float style={st.medal}>
                    <View style={st.medalInner}>
                      <MaterialCommunityIcons name={b.icon} size={46} color={colors.chalk} />
                    </View>
                  </Float>
                </>
              )}
              {b.logo ? (
                <View style={st.bannerLogo}>
                  <Image source={b.logo} style={{ width: 30, height: 30 }} contentFit="contain" />
                </View>
              ) : null}
              <Twinkle x="52%" y={22} size={10} delay={i * 500} />
              <Twinkle x="90%" y="62%" size={8} delay={i * 500 + 800} />
              <Twinkle x="70%" y="84%" size={6} delay={i * 500 + 1500} />
              <Sweep delay={i * 700} every={5200} />
              <View style={st.bannerTop}>
                <View style={st.bannerTag}>
                  <MaterialCommunityIcons name={b.icon} size={12} color={colors.gold} />
                  <Text style={st.bannerEyebrow}>{b.eyebrow}</Text>
                </View>
                {items.length > 1 ? (
                  <Text style={st.bannerCount}>
                    {i + 1}/{items.length}
                  </Text>
                ) : null}
              </View>
              <View style={{ maxWidth: '64%' }}>
                <Display size={b.title.length > 22 ? 24 : 29} color={colors.chalk} numberOfLines={3}>
                  {b.title}
                </Display>
                {b.sub ? (
                  <Text style={st.bannerSub} numberOfLines={2}>
                    {b.sub}
                  </Text>
                ) : null}
              </View>
              <View style={st.bannerCta}>
                <Text style={st.bannerCtaText}>{b.cta}</Text>
                <View style={st.bannerCtaArrow}>
                  <Ionicons name="arrow-forward" size={13} color={colors.chalk} />
                </View>
              </View>
            </LinearGradient>
          </PressableScale>
        ))}
      </ScrollView>
      {items.length > 1 ? (
        <View style={st.dots}>
          {items.map((b, i) => (
            <View key={b.key} style={[st.dot, i === page && st.dotOn]} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

// ---------------------------------------------------------------------------------------------- sport grid
/**
 * One chalk card holding a 4 x 2 grid of plain sport icons (no coloured tiles), split by hairlines like a results board.
 * The athlete's own sport comes first in red with a "Yours" tag; the last cell opens every sport.
 */
export function SportGrid({ sports, mine, onSport, onAll }: { sports: string[]; mine?: string; onSport: (s: string) => void; onAll: () => void }) {
  const shown = sports.slice(0, 7);
  const more = Math.max(sports.length - shown.length, 0);
  return (
    <View style={st.sportCard}>
      {shown.map((s, i) => {
        const yours = mine === s;
        return (
          <PressableScale
            key={s}
            onPress={() => onSport(s)}
            style={[st.sportCell, i % 4 !== 3 && st.sportCellRule, i < 4 && st.sportCellTop]}
            scaleTo={0.9}
            accessibilityRole="button"
            accessibilityLabel={`${s} scholarships`}
          >
            {yours ? (
              <View style={st.yours}>
                <Text style={st.yoursText}>YOURS</Text>
              </View>
            ) : null}
            <MaterialCommunityIcons name={sportIcon(s)} size={34} color={yours ? colors.brand600 : colors.ink} />
            <Text style={[st.sportName, yours && { color: colors.brand700 }]} numberOfLines={1}>
              {shortSport(s)}
            </Text>
          </PressableScale>
        );
      })}
      <PressableScale onPress={onAll} style={[st.sportCell, shown.length < 4 && st.sportCellTop]} scaleTo={0.9} accessibilityRole="button" accessibilityLabel={`All sports, ${more} more`}>
        <View style={st.allCircle}>
          <Text style={st.allNum}>+{more}</Text>
        </View>
        <View style={st.allRow}>
          <Text style={[st.sportName, { color: colors.brand600 }]}>All sports</Text>
        </View>
      </PressableScale>
    </View>
  );
}

// ---------------------------------------------------------------------------------------------- product-style rail
export function Rail<T>({ data, keyOf, render, width = 172 }: { data: T[]; keyOf: (t: T) => string; render: (t: T) => ReactNode; width?: number }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: space.lg, gap: space.md }}>
      {data.map((t) => (
        <View key={keyOf(t)} style={{ width }}>
          {render(t)}
        </View>
      ))}
    </ScrollView>
  );
}

/** Compact scholarship card: value block, name, deadline and seat chips, and an action button. */
export function MiniProgramme({ p, eligible, onAction }: { p: CatalogProgram; eligible?: boolean; onAction?: () => void }) {
  const router = useRouter();
  const logo = absoluteApiUrl(p.university.logoUrl);
  const left = p.applicationClosesAt ? daysUntil(p.applicationClosesAt) : null;
  const open = () => router.push({ pathname: '/programme/[id]', params: { id: p.id } });
  return (
    <PressableScale onPress={open} style={st.mini} scaleTo={0.97} accessibilityRole="link" accessibilityLabel={`${p.name}, ${p.university.name}, worth ${money(p.benefitsInr.totalValue)}`}>
      <View style={st.miniTop}>
        <View style={st.miniTopRow}>
          {logo ? <Image source={logo} style={st.miniLogo} contentFit="contain" /> : <View style={st.miniLogo} />}
          <View style={{ flex: 1 }} />
          <HeartButton p={p} size={18} />
        </View>
        <Display size={28} color={colors.brand700} style={{ marginTop: 8 }}>
          {money(p.benefitsInr.totalValue, 'INR', true)}
        </Display>
        <Text style={st.miniPer}>
          {money(p.benefitsInr.annualValue, 'INR', true)}/yr × {p.durationYears}
        </Text>
      </View>
      <View style={st.miniBody}>
        <Text style={st.miniName} numberOfLines={2}>
          {p.name}
        </Text>
        <Text style={st.miniUni} numberOfLines={1}>
          {p.university.shortName || p.university.name}
        </Text>
        <View style={st.miniChips}>
          {left !== null && left >= 0 ? (
            <View style={[st.pill, { backgroundColor: left <= 7 ? colors.brand50 : '#fdf0cf' }]}>
              <Ionicons name="time-outline" size={11} color={left <= 7 ? colors.brand700 : '#8a5a00'} />
              <Text style={[st.pillText, { color: left <= 7 ? colors.brand700 : '#8a5a00' }]}>{left === 0 ? 'Today' : `${left}d left`}</Text>
            </View>
          ) : null}
          {p.seatsLeft !== null ? (
            <View style={[st.pill, { backgroundColor: p.seatsLeft <= 5 ? colors.brand50 : colors.slate100 }]}>
              <Text style={[st.pillText, { color: p.seatsLeft <= 5 ? colors.brand700 : colors.slate600 }]}>{p.seatsLeft} seats</Text>
            </View>
          ) : null}
        </View>
        {eligible ? (
          <View style={st.okRow}>
            <Ionicons name="checkmark-circle" size={13} color={colors.accent700} />
            <Text style={st.okText}>You’re eligible</Text>
          </View>
        ) : null}
        <PressableScale onPress={onAction ?? open} style={[st.action, eligible && st.actionOn]} scaleTo={0.95} accessibilityRole="button" accessibilityLabel={eligible ? `Apply to ${p.name}` : `View ${p.name}`}>
          <Text style={[st.actionText, eligible && { color: colors.chalk }]}>{eligible ? 'APPLY' : 'VIEW'}</Text>
        </PressableScale>
      </View>
    </PressableScale>
  );
}

// ---------------------------------------------------------------------------------------------- universities
export function UniBubbles({ unis }: { unis: CatalogUniversity[] }) {
  const router = useRouter();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: space.lg, gap: space.lg }}>
      {unis.map((u) => {
        const logo = absoluteApiUrl(u.logoUrl);
        return (
          <PressableScale key={u.id} onPress={() => router.push({ pathname: '/university/[slug]', params: { slug: u.slug } })} style={st.bubble} accessibilityRole="link" accessibilityLabel={`${u.name}, ${u.openPrograms} open`}>
            <View style={st.bubbleRing}>
              {logo ? <Image source={logo} style={st.bubbleImg} contentFit="contain" /> : <Ionicons name="school" size={30} color={colors.ink} />}
            </View>
            <Text style={st.bubbleName} numberOfLines={2}>
              {u.shortName || u.name}
            </Text>
            <Text style={st.bubbleSub}>{u.openPrograms} open</Text>
          </PressableScale>
        );
      })}
    </ScrollView>
  );
}

// ---------------------------------------------------------------------------------------------- how it works
export function StepsStrip({ steps, onPress }: { steps: { title: string }[]; onPress: () => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: space.lg, gap: space.sm }}>
      {steps.map((s, i) => (
        <PressableScale key={s.title} onPress={onPress} style={st.step} accessibilityRole="button" accessibilityLabel={`Step ${i + 1}: ${s.title}`}>
          <View style={[st.stepNum, { backgroundColor: TINTS[i % TINTS.length][0] }]}>
            <Text style={[st.stepNumText, { color: TINTS[i % TINTS.length][1] }]}>{i + 1}</Text>
          </View>
          <Text style={st.stepText} numberOfLines={2}>
            {s.title}
          </Text>
          {i < steps.length - 1 ? <Ionicons name="chevron-forward" size={14} color={colors.slate400} style={st.stepArrow} /> : null}
        </PressableScale>
      ))}
    </ScrollView>
  );
}

// ---------------------------------------------------------------------------------------------- trust
export function TrustGrid({ items }: { items: { title: string; text: string }[] }) {
  const icons: Ion[] = ['ribbon', 'eye', 'key', 'lock-closed'];
  return (
    <View style={st.trust}>
      {items.slice(0, 4).map((p, i) => (
        <View key={p.title} style={st.trustCard}>
          <View style={[st.trustIcon, { backgroundColor: TINTS[(i + 1) % TINTS.length][0] }]}>
            <Ionicons name={icons[i] ?? 'checkmark-circle'} size={18} color={TINTS[(i + 1) % TINTS.length][1]} />
          </View>
          <Text style={st.trustTitle}>{p.title}</Text>
          <Text style={st.trustText}>{p.text}</Text>
        </View>
      ))}
    </View>
  );
}

// ---------------------------------------------------------------------------------------------- floating bar
export function FloatingBar({ icon, title, sub, tone, onPress }: { icon: Ion; title: string; sub: string; tone: 'red' | 'green' | 'ink'; onPress: () => void }) {
  const bg = tone === 'red' ? colors.brand600 : tone === 'green' ? colors.accent700 : colors.ink;
  return (
    <Animated.View entering={FadeInDown.delay(500).duration(420)} style={st.floatWrap} pointerEvents="box-none">
      <PressableScale onPress={onPress} style={[st.float, { backgroundColor: bg }]} scaleTo={0.97} accessibilityRole="button" accessibilityLabel={`${title}. ${sub}`}>
        <View style={st.floatIcon}>
          <Ionicons name={icon} size={20} color={colors.chalk} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={st.floatTitle} numberOfLines={1}>
            {title}
          </Text>
          <Text style={st.floatSub} numberOfLines={1}>
            {sub}
          </Text>
        </View>
        <View style={st.floatGo}>
          <Ionicons name="chevron-forward" size={18} color={bg} />
        </View>
      </PressableScale>
    </Animated.View>
  );
}

const st = StyleSheet.create({
  ring: { position: 'absolute', borderRadius: 999, borderWidth: 18, borderColor: 'rgba(255,255,255,0.07)' },
  medal: { position: 'absolute', right: 18, top: '50%', marginTop: -52, width: 104, height: 104, borderRadius: 52, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' },
  medalInner: { width: 80, height: 80, borderRadius: 40, backgroundColor: 'rgba(255,255,255,0.16)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)', alignItems: 'center', justifyContent: 'center' },
  bannerTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space.md },
  bannerTag: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: 'rgba(18,17,16,0.35)', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  bannerPhoto: { position: 'absolute', top: 0, bottom: 0, right: 0, width: '70%' },
  bannerLogo: { position: 'absolute', right: 14, bottom: 14, width: 42, height: 42, borderRadius: 12, backgroundColor: colors.chalk, alignItems: 'center', justifyContent: 'center' },
  bannerCount: { fontFamily: fonts.monoBold, fontSize: 10.5, color: 'rgba(255,253,248,0.75)' },
  bannerCtaArrow: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  sportCard: { marginHorizontal: space.lg, flexDirection: 'row', flexWrap: 'wrap', backgroundColor: colors.chalk, borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line, overflow: 'hidden', shadowColor: '#121110', shadowOpacity: 0.07, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 3 },
  sportCell: { width: '25%', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 18, paddingHorizontal: 4 },
  sportCellRule: { borderRightWidth: StyleSheet.hairlineWidth, borderRightColor: colors.line },
  sportCellTop: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  sportName: { fontSize: 11.5, fontFamily: fonts.bold, color: colors.ink, textAlign: 'center' },
  allCircle: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.brand600, alignItems: 'center', justifyContent: 'center' },
  allNum: { fontSize: 14, fontFamily: fonts.black, color: colors.chalk },
  allRow: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  secHead: { flexDirection: 'row', alignItems: 'flex-end', paddingHorizontal: space.lg, marginBottom: space.md, gap: space.md },
  secTitle: { fontSize: 19, fontFamily: fonts.extrabold, color: colors.ink, letterSpacing: -0.2 },
  secSub: { fontSize: 12.5, color: colors.slate500, marginTop: 2 },
  secMore: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingBottom: 2 },
  secMoreText: { fontSize: 13.5, fontFamily: fonts.bold, color: colors.brand600 },

  search: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 50, borderRadius: 12, backgroundColor: colors.chalk, paddingHorizontal: 14 },
  searchFixed: { fontSize: 15, color: colors.slate500 },
  searchHint: { fontSize: 15, fontFamily: fonts.semibold, color: colors.ink, lineHeight: 22 },
  searchDivider: { width: 1, height: 22, backgroundColor: colors.line },

  banner: { borderRadius: 22, padding: space.lg, minHeight: 204, overflow: 'hidden', justifyContent: 'space-between' },
  bannerEyebrow: { fontFamily: fonts.monoBold, fontSize: 10, letterSpacing: 1.1, textTransform: 'uppercase', color: colors.chalk },
  bannerSub: { color: 'rgba(255,253,248,0.9)', fontSize: 13, lineHeight: 18, marginTop: 6 },
  bannerCta: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', backgroundColor: colors.chalk, borderRadius: 999, paddingLeft: 14, paddingRight: 5, paddingVertical: 5, marginTop: space.md },
  bannerCtaText: { fontSize: 13, fontFamily: fonts.extrabold, color: colors.ink },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 5, marginTop: 10 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.slate300 },
  dotOn: { width: 22, backgroundColor: colors.brand600 },

  yours: { position: 'absolute', top: 6, right: 6, backgroundColor: colors.brand600, borderRadius: 999, paddingHorizontal: 5, paddingVertical: 1 },
  yoursText: { color: colors.chalk, fontSize: 7.5, fontFamily: fonts.extrabold, letterSpacing: 0.5 },

  mini: { flex: 1, backgroundColor: colors.chalk, borderRadius: 14, borderWidth: 1, borderColor: colors.line, overflow: 'hidden' },
  miniTop: { backgroundColor: '#fff4ef', padding: space.md, paddingBottom: space.sm },
  miniTopRow: { flexDirection: 'row', alignItems: 'center' },
  miniLogo: { width: 30, height: 30, borderRadius: 8, backgroundColor: colors.chalk },
  miniPer: { fontSize: 11.5, color: colors.slate600, marginTop: 2 },
  miniBody: { padding: space.md, paddingTop: space.sm, gap: 6, flex: 1 },
  miniName: { fontSize: 13.5, fontFamily: fonts.bold, color: colors.ink, lineHeight: 17, minHeight: 34 },
  miniUni: { fontSize: 11.5, color: colors.slate500 },
  miniChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 3, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 3 },
  pillText: { fontSize: 10.5, fontFamily: fonts.bold },
  okRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  okText: { fontSize: 11.5, fontFamily: fonts.semibold, color: colors.accent700 },
  action: { marginTop: 'auto', height: 34, borderRadius: 9, borderWidth: 1.5, borderColor: colors.accent600, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent50 },
  actionOn: { backgroundColor: colors.accent600 },
  actionText: { fontSize: 13, fontFamily: fonts.black, color: colors.accent700, letterSpacing: 0.6 },

  bubble: { width: 78, alignItems: 'center', gap: 4 },
  bubbleRing: { width: 70, height: 70, borderRadius: 35, backgroundColor: colors.chalk, borderWidth: 2, borderColor: colors.brand100, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  bubbleImg: { width: 50, height: 50 },
  bubbleName: { fontSize: 11.5, fontFamily: fonts.semibold, color: colors.ink, textAlign: 'center', lineHeight: 14 },
  bubbleSub: { fontSize: 10.5, color: colors.accent700, fontFamily: fonts.semibold },

  step: { width: 118, backgroundColor: colors.chalk, borderRadius: 12, borderWidth: 1, borderColor: colors.line, padding: space.md, gap: 8 },
  stepNum: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  stepNumText: { fontSize: 14, fontFamily: fonts.black },
  stepText: { fontSize: 12.5, fontFamily: fonts.bold, color: colors.ink, lineHeight: 16 },
  stepArrow: { position: 'absolute', right: 8, top: 18 },

  trust: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: space.lg, gap: space.sm },
  trustCard: { flexBasis: '48%', flexGrow: 1, backgroundColor: colors.chalk, borderRadius: 12, borderWidth: 1, borderColor: colors.line, padding: space.md, gap: 6 },
  trustIcon: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  trustTitle: { fontSize: 13, fontFamily: fonts.extrabold, color: colors.ink, lineHeight: 17 },
  trustText: { fontSize: 11.5, color: colors.slate600, lineHeight: 15.5 },

  floatWrap: { position: 'absolute', left: space.md, right: space.md, bottom: space.md },
  float: { flexDirection: 'row', alignItems: 'center', gap: space.md, borderRadius: 14, paddingVertical: 10, paddingHorizontal: 12, shadowColor: '#121110', shadowOpacity: 0.25, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 8 },
  floatIcon: { width: 36, height: 36, borderRadius: 10, backgroundColor: 'rgba(255,253,248,0.18)', alignItems: 'center', justifyContent: 'center' },
  floatTitle: { color: colors.chalk, fontSize: 14.5, fontFamily: fonts.extrabold },
  floatSub: { color: 'rgba(255,253,248,0.82)', fontSize: 12, marginTop: 1 },
  floatGo: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.chalk, alignItems: 'center', justifyContent: 'center' },
});

