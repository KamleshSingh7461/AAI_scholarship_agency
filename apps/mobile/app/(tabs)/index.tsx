import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { setStatusBarStyle } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useState, type ComponentProps, type ReactNode } from 'react';
import { Pressable, RefreshControl, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { Extrapolation, interpolate, runOnJS, useAnimatedReaction, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { sportKey } from '@aci/contracts';
import { useAuth } from '@/auth/auth-context';
import { Avatar } from '@/ui/avatar';
import { CampusArt, CoinsArt, Float, HeroBackdrop, PhoneArt, Sweep, TrophyArt, Twinkle } from '@/home/art';
import { HeroDeck } from '@/home/hero-deck';
import { Banners, FloatingBar, MiniProgramme, Rail, SectionTitle, SportGrid, type Banner } from '@/home/blocks';
import { nextStep, NextStepCard, NextStepSkeleton } from '@/home/next-step';
import { ADMIN_FEE, COMPANY, HOW_IT_WORKS, PROMISES } from '@/lib/company';
import { eligibilityFor } from '@/lib/eligibility';
import { absoluteApiUrl, ATHLETE_PORTAL_URL } from '@/lib/config';
import { date, daysUntil, money } from '@/lib/format';
import { callSupport, emailSupport, whatsappSupport } from '@/lib/links';
import type { Application, Award, CatalogProgram, CatalogStats, CatalogUniversity, Envelope, MeResponse, Page } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { useShortlist } from '@/lib/shortlist';
import { ProgrammeCard, UniversityCard } from '@/ui/cards';
import { Carousel, PressableScale, Reveal, Shimmer, useCountUp } from '@/ui/motion';
import { Display, Eyebrow, Text } from '@/ui/text';
import { colors, fonts, radius, shadow, space } from '@/ui/theme';

type IconName = ComponentProps<typeof Ionicons>['name'];
const LOGO = require('../../assets/icon.png');
const HERO_H = 460;

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};

/**
 * Home. Public visitors get the pitch and the live catalogue; logged-in athletes also get a greeting and the one
 * thing they should do next. Parallax campus photo, a top bar that fills in on scroll, count-up numbers,
 * swipeable rows and staggered entrances.
 */
export default function HomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { status } = useAuth();
  const authed = status === 'authenticated';
  const shortlist = useShortlist();

  const stats = useApi<CatalogStats>('/catalog/stats');
  const programs = useApi<Page<CatalogProgram>>('/catalog/programs', { pageSize: 30 });
  const unis = useApi<CatalogUniversity[]>('/catalog/universities');
  const me = useApi<MeResponse>(authed ? '/athletes/me' : null);
  const apps = useApi<Page<Application>>(authed ? '/applications/mine' : null, { pageSize: 20 });
  const awards = useApi<Award[]>(authed ? '/awards/mine' : null);
  const envelopes = useApi<Envelope[]>(authed ? '/esign/envelopes/mine' : null);
  const all = [stats, programs, unis, ...(authed ? [me, apps, awards, envelopes] : [])];
  const [pulling, setPulling] = useState(false);

  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => {
    scrollY.value = e.contentOffset.y;
  });
  const heroImg = useAnimatedStyle(() => ({
    transform: [
      { translateY: interpolate(scrollY.value, [-200, 0, HERO_H], [-100, 0, HERO_H * 0.45], Extrapolation.CLAMP) },
      { scale: interpolate(scrollY.value, [-200, 0], [1.35, 1], Extrapolation.CLAMP) },
    ],
  }));
  // The floating bar appears once the hero (and its own call to action) has scrolled away.
  const [pastHero, setPastHero] = useState(false);
  useFocusEffect(
    useCallback(() => {
      setStatusBarStyle(pastHero ? 'dark' : 'light', true);
      return () => setStatusBarStyle('dark', true);
    }, [pastHero]),
  );
  useAnimatedReaction(
    () => scrollY.value > HERO_H - 160,
    (now, before) => {
      if (now !== before) runOnJS(setPastHero)(now);
    },
  );
  const heroText = useAnimatedStyle(() => ({ opacity: interpolate(scrollY.value, [0, HERO_H * 0.55], [1, 0], Extrapolation.CLAMP) }));
  const barBg = useAnimatedStyle(() => ({ opacity: interpolate(scrollY.value, [HERO_H - 200, HERO_H - 120], [0, 1], Extrapolation.CLAMP) }));
  const barLight = useAnimatedStyle(() => ({ opacity: interpolate(scrollY.value, [HERO_H - 200, HERO_H - 120], [1, 0], Extrapolation.CLAMP) }));
  const barDark = useAnimatedStyle(() => ({ opacity: interpolate(scrollY.value, [HERO_H - 200, HERO_H - 120], [0, 1], Extrapolation.CLAMP) }));

  const openCount = useCountUp(stats.data?.openPrograms);
  const seats = useCountUp(stats.data?.seatsLeft);
  const value = useCountUp(stats.data?.availableValueInr, 1500);
  const cardW = Math.min(width - space.lg * 2 - 28, 420);
  const items = programs.data?.items ?? [];
  const soonest = items.map((p) => p.applicationClosesAt).filter((d): d is string => !!d).sort()[0];
  const firstName = me.data?.profile.firstName;
  const step = me.data && apps.data && awards.data && envelopes.data ? nextStep(me.data, apps.data.items, awards.data, envelopes.data) : null;
  const go = (href: Href | 'portal') => router.push(href === 'portal' ? '/me' : href);

  // Scholarships this athlete can apply for right now (same rules as the server).
  const eligible = me.data ? items.filter((p) => p.isOpen && eligibilityFor(me.data, p).state === 'eligible') : [];

  // Sports: the athlete's own sport first.
  const mineKey = sportKey(me.data?.profile.sports?.primarySport);
  const sports = stats.data?.sports ?? [];
  const mine = mineKey ? sports.find((s) => sportKey(s) === mineKey) : undefined;
  const orderedSports = mine ? [mine, ...sports.filter((s) => s !== mine)] : sports;

  const banners = buildBanners(items, unis.data ?? []);
  // Floating bar: sign up (visitors) or the athlete's urgent next step.
  const floating = !authed
    ? { icon: 'person-add' as IconName, title: 'Create your free athlete profile', sub: 'Mobile number + one-time code · about 5 minutes', tone: 'red' as const, onPress: () => router.push('/login') }
    : step?.tone === 'red'
      ? { icon: step.icon, title: step.title, sub: `${step.cta} · ${step.eyebrow}`, tone: 'red' as const, onPress: () => go(step.href) }
      : null;

  const refresh = async () => {
    setPulling(true);
    await Promise.all(all.map((q) => q.refresh()));
    setPulling(false);
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.paper }}>
      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={{ paddingBottom: floating ? 110 : space.xxl }}
        refreshControl={<RefreshControl refreshing={pulling} onRefresh={refresh} tintColor={colors.chalk} progressViewOffset={insets.top + 40} />}
      >
        {/* Hero: campus photo with parallax, ink gradient, headline, live numbers. */}
        <View style={[st.hero, { minHeight: HERO_H + insets.top }]}>
          <Animated.View style={[StyleSheet.absoluteFill, heroImg]}>
            <HeroBackdrop photo={absoluteApiUrl(unis.data?.find((u) => u.coverImageUrl)?.coverImageUrl)} />
          </Animated.View>
          <LinearGradient colors={['rgba(18,17,16,0)', 'rgba(18,17,16,0.25)', colors.ink]} locations={[0, 0.6, 1]} style={StyleSheet.absoluteFill} />
          <Animated.View
            style={[
              st.heroInner,
              { paddingTop: insets.top + 84, minHeight: HERO_H + insets.top, paddingLeft: space.lg + insets.left, paddingRight: space.lg + insets.right },
              heroText,
            ]}
          >
            <Reveal index={0}>
              <View style={st.heroPill}>
                <View style={st.heroDot} />
                <Text style={st.heroPillText}>{authed && firstName ? `${greeting()}, ${firstName}` : 'Admissions open · Sports scholarships'}</Text>
              </View>
              <Display size={38} color={colors.chalk} style={{ marginTop: space.md }}>
                {authed ? 'Your next race ' : 'Study on a scholarship your '}
                <Display size={38} color={colors.gold}>
                  {authed ? 'starts here.' : 'sport earned.'}
                </Display>
              </Display>
            </Reveal>
            <Reveal index={1}>
              <Text style={st.heroStats}>
                <Text style={{ color: colors.accent300 }}>{openCount === undefined ? '–' : Math.round(openCount)} open</Text>
                {'  ·  '}
                {seats === undefined ? '–' : Math.round(seats)} seats left{'  ·  '}
                <Text style={{ color: colors.gold }}>{value === undefined ? '–' : money(value, 'INR', true)} on offer</Text>
              </Text>
              {items.length ? <HeroDeck items={items} /> : null}
            </Reveal>
            <Reveal index={2}>
              <View style={st.heroActions}>
                {!authed ? (
                  <PressableScale onPress={() => router.push('/login')} style={[st.heroCta, { flex: 1 }]} accessibilityRole="button" accessibilityLabel="Create your athlete profile">
                    <Text style={st.heroCtaText}>Create free profile</Text>
                    <View style={st.heroCtaArrow}>
                      <Ionicons name="arrow-forward" size={16} color={colors.brand600} />
                    </View>
                  </PressableScale>
                ) : null}
                <PressableScale
                  onPress={() => router.push('/scholarships')}
                  style={[st.heroGhost, authed && { flex: 1 }]}
                  accessibilityRole="button"
                  accessibilityLabel="Browse scholarships"
                >
                  <Ionicons name="trophy-outline" size={18} color={colors.chalk} />
                  {authed ? <Text style={st.heroGhostText}>Browse scholarships</Text> : null}
                </PressableScale>
              </View>
              <View style={st.heroTrust}>
                {['Free to apply', 'Pay after approval', 'Verified universities'].map((t) => (
                  <View key={t} style={st.heroTrustItem}>
                    <Ionicons name="checkmark-circle" size={13} color={colors.accent300} />
                    <Text style={st.heroTrustText}>{t}</Text>
                  </View>
                ))}
              </View>
            </Reveal>
          </Animated.View>
        </View>

        <View style={st.sheet}>
          {authed ? <Reveal index={2}>{step ? <NextStepCard step={step} onPortal={() => WebBrowser.openBrowserAsync(ATHLETE_PORTAL_URL)} /> : <NextStepSkeleton />}</Reveal> : null}

          <Reveal index={3}>
            <PressableScale onPress={() => router.push({ pathname: '/scholarships', params: { focus: '1' } })} style={st.search} scaleTo={0.985} accessibilityRole="search" accessibilityLabel="Search scholarships">
              <Ionicons name="search" size={20} color={colors.slate500} />
              <Text style={st.searchText}>Search scholarships, universities</Text>
            </PressableScale>
          </Reveal>

          {banners.length ? (
            <Reveal index={4} style={{ marginHorizontal: -space.lg }}>
              <Banners items={banners} />
            </Reveal>
          ) : null}

          {orderedSports.length ? (
            <Reveal index={4} style={{ marginHorizontal: -space.lg }}>
              <SectionHead title="Find by sport" style={{ paddingHorizontal: space.lg }} more={{ label: 'All sports', onPress: () => router.push('/scholarships') }} />
              <SportGrid sports={orderedSports} mine={mine} onSport={(s) => router.push({ pathname: '/scholarships', params: { sport: s } })} onAll={() => router.push('/scholarships')} />
            </Reveal>
          ) : stats.loading ? (
            <View style={{ flexDirection: 'row', gap: space.sm }}>
              {[0, 1, 2, 3].map((i) => (
                <Shimmer key={i} style={{ flex: 1, aspectRatio: 1, borderRadius: 16 }} />
              ))}
            </View>
          ) : null}

          <Reveal index={5}>
            <View style={st.shortcuts}>
              <Tile
                icon="trophy"
                title="Scholarships"
                value={stats.data ? String(stats.data.openPrograms) : undefined}
                sub={stats.data ? 'open now' : 'Browse all'}
                colors={[colors.brand600, '#7f1218']}
                onPress={() => router.push('/scholarships')}
              />
              <Tile
                icon="school"
                title="Universities"
                value={stats.data ? String(stats.data.universities) : undefined}
                sub={stats.data ? `partner${stats.data.universities === 1 ? '' : 's'}` : 'Partners'}
                colors={['#4c1d95', '#1e2540']}
                onPress={() => router.push('/universities')}
              />
              {authed ? (
                <Tile icon="person" title="My profile" sub="Details and documents" colors={['#16913c', '#0b5e2a']} onPress={() => router.push('/profile')} />
              ) : (
                <Tile icon="log-in" title="Log in" sub="Mobile + one-time code" colors={['#16913c', '#0b5e2a']} onPress={() => router.push('/login')} />
              )}
              <Tile icon="pricetag" title="Fees" sub="Free to apply" colors={['#e08a00', '#b4400b']} onPress={() => router.push('/about')} />
            </View>
          </Reveal>

          {eligible.length ? (
            <Reveal index={6} style={{ marginHorizontal: -space.lg }}>
              <SectionTitle
                title="Picked for you"
                sub={`${eligible.length} scholarship${eligible.length === 1 ? '' : 's'} you can apply for today`}
                more={{ onPress: () => router.push({ pathname: '/scholarships', params: { filter: 'eligible' } }) }}
              />
              <Rail data={eligible} keyOf={(p) => p.id} render={(p) => <MiniProgramme p={p} eligible onAction={() => router.push({ pathname: '/apply/[programId]', params: { programId: p.id } })} />} />
            </Reveal>
          ) : null}

          {shortlist.saved.length ? (
            <Reveal index={6}>
              <SectionHead title="Your shortlist" more={{ label: 'See all', onPress: () => router.push('/scholarships') }} />
              <View style={st.shortlist}>
                {shortlist.saved.slice(0, 3).map((sv, i) => {
                  const left = sv.closesAt ? daysUntil(sv.closesAt) : null;
                  return (
                    <Pressable
                      key={sv.id}
                      onPress={() => router.push({ pathname: '/programme/[id]', params: { id: sv.id } })}
                      style={({ pressed }) => [st.slRow, i > 0 && st.slRule, pressed && { backgroundColor: colors.slate100 }]}
                      accessibilityRole="link"
                    >
                      <Ionicons name="heart" size={18} color={colors.brand600} />
                      <View style={{ flex: 1 }}>
                        <Text style={st.slName} numberOfLines={1}>
                          {sv.name}
                        </Text>
                        <Text style={st.slSub} numberOfLines={1}>
                          {sv.university}
                          {sv.closesAt ? ` · apply by ${date(sv.closesAt)}` : ''}
                        </Text>
                      </View>
                      {left !== null && left >= 0 ? (
                        <View style={[st.slDays, left <= 7 && { backgroundColor: colors.brand600 }]}>
                          <Text style={st.slDaysText}>{left === 0 ? 'Today' : `${left}d`}</Text>
                        </View>
                      ) : null}
                      {shortlist.hasReminder(sv.id) ? <Ionicons name="notifications" size={16} color={colors.ink} /> : null}
                    </Pressable>
                  );
                })}
              </View>
            </Reveal>
          ) : null}

          <Reveal index={6} style={{ marginHorizontal: -space.lg }}>
            <SectionHead
              title="Open now"
              style={{ paddingHorizontal: space.lg }}
              badge={soonest && daysUntil(soonest) > 0 ? `Closes in ${daysUntil(soonest)} days` : undefined}
              more={{ label: 'See all', onPress: () => router.push('/scholarships') }}
            />
            {items.length ? (
              <Carousel data={items} itemWidth={cardW} inset={space.lg} keyOf={(p) => p.id} renderItem={(p) => <ProgrammeCard p={p} fill />} />
            ) : programs.loading ? (
              <View style={{ paddingHorizontal: space.lg }}>
                <Shimmer style={{ height: 300, borderRadius: radius.lg }} />
              </View>
            ) : (
              <Text style={[st.muted, { paddingHorizontal: space.lg }]}>No scholarships are open right now.</Text>
            )}
          </Reveal>

          <Reveal index={7} style={{ marginHorizontal: -space.lg }}>
            <SectionHead title="How it works" style={{ paddingHorizontal: space.lg }} />
            <Carousel
              data={HOW_IT_WORKS}
              itemWidth={Math.min(width * 0.68, 300)}
              inset={space.lg}
              keyOf={(s) => s.title}
              renderItem={(s, i) => (
                <View style={st.stepCard}>
                  <Display size={64} color={colors.brand600}>
                    {String(i + 1).padStart(2, '0')}
                  </Display>
                  <Text style={st.stepTitle}>{s.title}</Text>
                  <Text style={st.stepText}>{s.text}</Text>
                </View>
              )}
            />
          </Reveal>

          {unis.data?.length ? (
            <Reveal index={8} style={{ marginHorizontal: -space.lg }}>
              <SectionHead title="Partner universities" style={{ paddingHorizontal: space.lg }} more={{ label: 'See all', onPress: () => router.push('/universities') }} />
              <Carousel data={unis.data} itemWidth={cardW} inset={space.lg} keyOf={(u) => u.id} renderItem={(u) => <UniversityCard u={u} fill />} />
            </Reveal>
          ) : null}

          <Reveal index={9}>
            <SectionHead title="Why athletes trust us" />
            <View style={st.trust}>
              {PROMISES.map((p, i) => (
                <View key={p.title} style={st.trustItem}>
                  <Ionicons name={(['ribbon-outline', 'eye-outline', 'key-outline', 'lock-closed-outline'] as IconName[])[i] ?? 'checkmark-circle-outline'} size={24} color={colors.accent700} />
                  <Text style={st.trustTitle}>{p.title}</Text>
                  <Text style={st.trustText}>{p.text}</Text>
                </View>
              ))}
            </View>
          </Reveal>

          <Reveal index={10}>
            <View style={st.help}>
              <LinearGradient colors={[colors.ink, '#2a1416', colors.brand700]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
              <View style={[st.helpRing, { width: 200, height: 200, right: -60, top: -70 }]} />
              <View style={st.helpHead}>
                <View style={{ flex: 1 }}>
                  <View style={st.helpLive}>
                    <View style={st.helpDot} />
                    <Text style={st.helpLiveText}>Real people · Mon–Sat, 10 AM–6 PM</Text>
                  </View>
                  <Display size={30} color={colors.chalk} style={{ marginTop: space.md }}>
                    Need help? Talk to our athlete team
                  </Display>
                </View>
                <View style={st.helpMedal}>
                  <Ionicons name="headset" size={30} color={colors.ink} />
                </View>
              </View>
              <Text style={st.helpText}>Questions about eligibility, documents, fees or your application. We reply the same working day.</Text>
              <View style={st.helpRow}>
                <HelpAction icon="call" label="Call" tint={colors.accent500} onPress={callSupport} />
                <HelpAction icon="logo-whatsapp" label="WhatsApp" tint="#25d366" onPress={whatsappSupport} />
                <HelpAction icon="mail" label="Email" tint={colors.gold} onPress={() => emailSupport()} />
              </View>
              <PressableScale onPress={() => router.push('/contact')} style={st.helpMore} accessibilityRole="link" accessibilityLabel="All ways to reach us">
                <Text style={st.helpMoreText}>All ways to reach us</Text>
                <Ionicons name="arrow-forward" size={14} color={colors.chalk} />
              </PressableScale>
            </View>
          </Reveal>

          <Text style={st.footer}>{COMPANY.legalName}</Text>
        </View>
      </Animated.ScrollView>

      {/* Top bar: transparent over the photo, fills with paper once the photo scrolls away. */}
      <View style={[st.bar, { paddingTop: insets.top + 6 }]} pointerEvents="box-none">
        <Animated.View style={[StyleSheet.absoluteFill, st.barBg, barBg]} pointerEvents="none" />
        <Image source={LOGO} style={st.barLogo} contentFit="contain" />
        <View style={{ flex: 1 }}>
          <Animated.Text style={[st.barTitle, { color: colors.chalk }, barLight]}>Alumni Connect India</Animated.Text>
          <Animated.Text style={[st.barTitle, st.barTitleOver, { color: colors.ink }, barDark]}>Alumni Connect India</Animated.Text>
        </View>
        <BarIcon name="search" onPress={() => router.push({ pathname: '/scholarships', params: { focus: '1' } })} light={barLight} dark={barDark} label="Search" />
        <BarIcon name="help-circle-outline" onPress={() => router.push('/contact')} light={barLight} dark={barDark} label="Help" />
        {status === 'authenticated' ? (
          <Pressable onPress={() => router.push('/profile')} hitSlop={6} style={[st.barBtn, st.center]} accessibilityRole="button" accessibilityLabel="My profile">
            <Avatar size={32} ring={colors.chalk} />
          </Pressable>
        ) : (
          <BarIcon name="person-circle-outline" onPress={() => router.push('/login')} light={barLight} dark={barDark} label="Log in" />
        )}
      </View>

      {floating && pastHero ? <FloatingBar {...floating} /> : null}
    </View>
  );
}

/** Offer banners: biggest award, next deadline, the fee promise, a partner university. */
function buildBanners(items: CatalogProgram[], unis: CatalogUniversity[]): Banner[] {
  const out: Banner[] = [];
  const photoOf = (universityId: string) => absoluteApiUrl(unis.find((x) => x.id === universityId)?.coverImageUrl);
  const open = items.filter((p) => p.isOpen);
  const top = [...open].sort((a, b) => b.benefitsInr.totalValue - a.benefitsInr.totalValue)[0];
  if (top)
    out.push({
      key: 'top',
      eyebrow: 'Biggest award open now',
      title: `Up to ${money(top.benefitsInr.totalValue, 'INR', true)}`,
      sub: `${top.name} · ${top.university.shortName || top.university.name}`,
      cta: 'See scholarship',
      gradient: [colors.brand600, '#7f1218'],
      icon: 'trophy',
      image: photoOf(top.university.id),
      logo: absoluteApiUrl(top.university.logoUrl),
      href: { pathname: '/programme/[id]', params: { id: top.id } },
    });
  const closing = open
    .filter((p) => p.applicationClosesAt && daysUntil(p.applicationClosesAt) >= 0)
    .sort((a, b) => (a.applicationClosesAt! < b.applicationClosesAt! ? -1 : 1))[0];
  if (closing) {
    const d = daysUntil(closing.applicationClosesAt!);
    out.push({
      key: 'closing',
      eyebrow: d === 0 ? 'Closes today' : `Closes in ${d} day${d === 1 ? '' : 's'}`,
      title: closing.name,
      sub: `Apply by ${date(closing.applicationClosesAt)}`,
      cta: 'Apply before it closes',
      gradient: ['#e08a00', '#b4400b'],
      icon: 'timer-sand',
      image: photoOf(closing.university.id),
      logo: absoluteApiUrl(closing.university.logoUrl),
      href: { pathname: '/programme/[id]', params: { id: closing.id } },
    });
  }
  out.push({
    key: 'fees',
    eyebrow: 'Free to apply',
    title: 'Pay only once you’re approved',
    sub: `Our admin fee (${ADMIN_FEE.percent}% + GST) is due only after a university approves you.`,
    cta: 'Fees and FAQs',
    gradient: ['#16913c', '#0b5e2a'],
    icon: 'hand-coin',
    href: '/about',
  });
  const u = unis.find((x) => x.openPrograms > 0);
  if (u)
    out.push({
      key: 'uni',
      eyebrow: 'Partner university',
      title: u.name,
      sub: `${u.openPrograms} scholarship${u.openPrograms === 1 ? '' : 's'} open${u.city ? ` · ${u.city}` : ''}`,
      cta: 'Visit campus page',
      gradient: ['#4c1d95', '#1e2540'],
      icon: 'school',
      image: absoluteApiUrl(u.coverImageUrl),
      logo: absoluteApiUrl(u.logoUrl),
      href: { pathname: '/university/[slug]', params: { slug: u.slug } },
    });
  return out;
}

function BarIcon({ name, onPress, light, dark, label }: { name: IconName; onPress: () => void; light: object; dark: object; label: string }) {
  return (
    <Pressable onPress={onPress} hitSlop={6} style={st.barBtn} accessibilityRole="button" accessibilityLabel={label}>
      <Animated.View style={[StyleSheet.absoluteFill, st.center, light]}>
        <Ionicons name={name} size={23} color={colors.chalk} />
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, st.center, dark]}>
        <Ionicons name={name} size={23} color={colors.ink} />
      </Animated.View>
    </Pressable>
  );
}

function Score({ value, label, color }: { value: string; label: string; color: string; last?: boolean }) {
  return (
    <View style={st.score}>
      <Display size={28} color={color} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Display>
      <Eyebrow color={colors.onInkMuted} style={{ fontSize: 9, marginTop: 6 }} numberOfLines={1}>
        {label}
      </Eyebrow>
    </View>
  );
}

const TILE_ART: Record<string, { Art: (p: { size?: number }) => ReactNode; delay: number }> = {
  trophy: { Art: TrophyArt, delay: 0 },
  school: { Art: CampusArt, delay: 600 },
  person: { Art: PhoneArt, delay: 1200 },
  'log-in': { Art: PhoneArt, delay: 1200 },
  pricetag: { Art: CoinsArt, delay: 1800 },
};

/** Round, story-style shortcut: gradient ring, illustration inside, count badge, label underneath. */
function Tile({ icon, title, sub, value, colors: grad, onPress }: { icon: IconName; title: string; sub: string; value?: string; colors: [string, string]; onPress: () => void }) {
  const art = TILE_ART[icon] ?? TILE_ART.trophy;
  return (
    <PressableScale onPress={onPress} style={st.short} scaleTo={0.92} accessibilityRole="button" accessibilityLabel={value ? `${title}, ${value} ${sub}` : `${title}, ${sub}`}>
      <LinearGradient colors={[grad[0], colors.gold, grad[1]]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={st.shortRing}>
        <LinearGradient colors={grad} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={st.shortDisc}>
          <Float delay={art.delay} amount={3}>
            <art.Art size={58} />
          </Float>
          <Sweep delay={art.delay + 400} every={5000} />
        </LinearGradient>
      </LinearGradient>
      <Twinkle x="76%" y={2} size={9} delay={art.delay} color={colors.gold} />
      {value ? (
        <View style={[st.shortCount, { backgroundColor: grad[1] }]}>
          <Text style={st.shortCountText}>{value}</Text>
        </View>
      ) : null}
      <Text style={st.shortTitle} numberOfLines={1}>
        {title}
      </Text>
      <Text style={st.shortSub} numberOfLines={1}>
        {value ? sub : sub.split(' ')[0] === 'Mobile' ? 'One-time code' : sub}
      </Text>
    </PressableScale>
  );
}

function HelpAction({ icon, label, tint, onPress }: { icon: IconName; label: string; tint: string; onPress: () => void }) {
  return (
    <PressableScale onPress={onPress} style={st.helpBtn} scaleTo={0.95} accessibilityRole="button" accessibilityLabel={`${label} support`}>
      <View style={[st.helpBtnIcon, { backgroundColor: tint }]}>
        <Ionicons name={icon} size={18} color={colors.ink} />
      </View>
      <Text style={st.helpBtnText}>{label}</Text>
    </PressableScale>
  );
}

function SectionHead({ title, more, badge, style }: { title: string; more?: { label: string; onPress: () => void }; badge?: string; style?: object }) {
  return (
    <View style={[st.sectionHead, style]}>
      <View style={{ flex: 1, gap: 6 }}>
        {badge ? (
          <View style={st.badge}>
            <Ionicons name="time-outline" size={12} color={colors.brand700} />
            <Eyebrow color={colors.brand700} style={{ fontSize: 10 }}>
              {badge}
            </Eyebrow>
          </View>
        ) : null}
        <Display size={28}>{title}</Display>
      </View>
      {more ? (
        <Pressable onPress={more.onPress} hitSlop={10} accessibilityRole="link" style={st.more}>
          <Text style={st.moreText}>{more.label}</Text>
          <Ionicons name="arrow-forward" size={14} color={colors.ink} />
        </Pressable>
      ) : null}
    </View>
  );
}

const st = StyleSheet.create({
  shortcuts: { flexDirection: 'row', justifyContent: 'space-between', backgroundColor: colors.chalk, borderRadius: 22, paddingVertical: space.lg, paddingHorizontal: space.sm, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line, ...shadow },
  short: { width: '25%', alignItems: 'center' },
  shortRing: { width: 74, height: 74, borderRadius: 37, padding: 3, alignItems: 'center', justifyContent: 'center' },
  shortDisc: { width: '100%', height: '100%', borderRadius: 34, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderWidth: 2.5, borderColor: colors.chalk },
  shortCount: { position: 'absolute', top: 50, right: 6, minWidth: 24, height: 24, borderRadius: 12, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.chalk },
  shortCountText: { fontSize: 11.5, fontFamily: fonts.black, color: colors.chalk },
  shortTitle: { fontSize: 12.5, fontFamily: fonts.extrabold, color: colors.ink, marginTop: 8 },
  shortSub: { fontSize: 11, color: colors.slate500, marginTop: 1 },
  shortlist: { backgroundColor: colors.chalk, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line, overflow: 'hidden', ...shadow },
  slRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, paddingVertical: 14 },
  slRule: { borderTopWidth: 1, borderTopColor: colors.line },
  slName: { fontSize: 15, fontWeight: '800', color: colors.ink },
  slSub: { fontSize: 12.5, color: colors.slate500, marginTop: 2 },
  slDays: { backgroundColor: colors.ink, borderRadius: radius.xs, paddingHorizontal: 8, paddingVertical: 4 },
  slDaysText: { color: colors.chalk, fontSize: 12, fontWeight: '800' },
  center: { alignItems: 'center', justifyContent: 'center' },
  hero: { backgroundColor: colors.ink, overflow: 'hidden' },
  heroInner: { justifyContent: 'flex-end', paddingBottom: 56, gap: space.lg },
  heroPill: { flexDirection: 'row', alignItems: 'center', gap: 7, alignSelf: 'flex-start', backgroundColor: 'rgba(255,253,248,0.1)', borderWidth: 1, borderColor: 'rgba(255,253,248,0.14)', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  heroDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.accent300 },
  heroPillText: { fontSize: 12, fontFamily: fonts.bold, color: colors.chalk },
  heroActions: { flexDirection: 'row', gap: space.sm },
  heroCtaArrow: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.chalk, alignItems: 'center', justifyContent: 'center' },
  heroGhost: { minWidth: 56, minHeight: 56, borderRadius: 999, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18, backgroundColor: 'rgba(255,253,248,0.1)', borderWidth: 1, borderColor: 'rgba(255,253,248,0.2)' },
  heroGhostText: { fontSize: 15, fontFamily: fonts.extrabold, color: colors.chalk },
  heroTrust: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: space.md },
  heroTrustItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  heroTrustText: { fontSize: 11.5, fontFamily: fonts.semibold, color: 'rgba(255,253,248,0.8)' },
  scoreboard: { flexDirection: 'row', gap: space.sm },
  heroStats: { fontSize: 13, fontFamily: fonts.bold, color: colors.chalk, marginTop: -4 },
  score: { flex: 1, paddingVertical: space.md, paddingHorizontal: space.md, borderRadius: 16, backgroundColor: 'rgba(255,253,248,0.07)', borderWidth: 1, borderColor: 'rgba(255,253,248,0.12)' },
  heroCta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm, backgroundColor: colors.brand600, minHeight: 56, borderRadius: 999, paddingLeft: 22, paddingRight: 14 },
  heroCtaText: { color: colors.chalk, fontSize: 16, fontFamily: fonts.extrabold },
  sheet: { marginTop: -28, backgroundColor: colors.paper, borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingHorizontal: space.lg, paddingTop: space.xl, gap: space.xxl },
  search: { flexDirection: 'row', alignItems: 'center', gap: space.md, height: 54, borderRadius: radius.sm, backgroundColor: colors.chalk, paddingHorizontal: space.lg, borderWidth: 1, borderColor: colors.lineStrong },
  searchText: { fontSize: 15.5, color: colors.slate500 },
  sport: { width: 82, alignItems: 'center', gap: 8 },
  sportIcon: { width: 64, height: 64, borderRadius: radius.lg, backgroundColor: colors.chalk, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line, ...shadow },
  sportText: { fontSize: 12, fontWeight: '600', color: colors.ink, textAlign: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm + 2 },
  sectionHead: { flexDirection: 'row', alignItems: 'flex-end', gap: space.md, marginBottom: space.md },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', backgroundColor: colors.brand50, borderRadius: radius.xs, paddingHorizontal: 6, paddingVertical: 3 },
  more: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingBottom: 4 },
  moreText: { fontSize: 14, fontWeight: '700', color: colors.ink },
  muted: { color: colors.slate500, fontSize: 14 },
  stepCard: { flex: 1, backgroundColor: colors.chalk, borderRadius: radius.lg, padding: space.xl, minHeight: 230, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line, ...shadow },
  stepTitle: { fontSize: 18, fontWeight: '800', color: colors.ink, marginTop: space.sm },
  stepText: { fontSize: 14, color: colors.slate600, lineHeight: 20, marginTop: 6 },
  trust: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  trustItem: { flexBasis: '47%', flexGrow: 1, gap: 6, paddingTop: space.md, borderTopWidth: 2, borderTopColor: colors.ink },
  trustTitle: { fontSize: 14.5, fontWeight: '800', color: colors.ink, lineHeight: 19 },
  trustText: { fontSize: 13, color: colors.slate600, lineHeight: 18 },
  help: { borderRadius: 24, padding: space.lg + 4, overflow: 'hidden', ...shadow },
  helpRing: { position: 'absolute', borderRadius: 999, borderWidth: 18, borderColor: 'rgba(255,255,255,0.05)' },
  helpHead: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  helpLive: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', backgroundColor: 'rgba(255,253,248,0.1)', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  helpDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.accent300 },
  helpLiveText: { fontSize: 11, fontFamily: fonts.bold, color: colors.chalk },
  helpMedal: { width: 60, height: 60, borderRadius: 30, backgroundColor: colors.gold, alignItems: 'center', justifyContent: 'center', borderWidth: 4, borderColor: 'rgba(255,253,248,0.25)' },
  helpMore: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: space.md, paddingVertical: 8 },
  helpMoreText: { fontSize: 13.5, fontFamily: fonts.bold, color: colors.chalk },
  helpBtnIcon: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  helpText: { color: 'rgba(255,253,248,0.78)', fontSize: 13.5, marginTop: space.sm, lineHeight: 19 },
  helpRow: { flexDirection: 'row', gap: space.sm, marginTop: space.lg },
  helpBtn: { flex: 1, alignItems: 'center', gap: 6, backgroundColor: 'rgba(255,253,248,0.1)', borderRadius: 16, paddingVertical: space.md, borderWidth: 1, borderColor: 'rgba(255,253,248,0.12)' },

  helpBtnText: { fontSize: 13, fontFamily: fonts.extrabold, color: colors.chalk },
  footer: { fontSize: 12, color: colors.slate500, textAlign: 'center' },
  bar: { position: 'absolute', left: 0, right: 0, top: 0, flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, paddingBottom: 8 },
  barBg: { backgroundColor: colors.paper, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  barLogo: { width: 34, height: 34, borderRadius: radius.sm },
  barTitle: { fontSize: 16, fontFamily: 'Archivo_800ExtraBold' },
  barTitleOver: { position: 'absolute', left: 0, top: 0 },
  barBtn: { width: 40, height: 40 },
});
