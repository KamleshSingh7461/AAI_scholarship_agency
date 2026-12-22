import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { setStatusBarStyle } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useState, type ComponentProps, type ReactNode } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  runOnJS,
  useAnimatedReaction,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { sportKey } from '@aci/contracts';
import { useAuth } from '@/auth/auth-context';
import { Avatar } from '@/ui/avatar';
import { HeroMotion } from '@/home/art';
import { HeroDeck } from '@/home/hero-deck';
import { shortSport, sportIcon } from '@/home/sports';
import { SavingsCalculator } from '@/home/savings';
import { Banners, FloatingBar, MiniProgramme, Rail, SectionTitle, type Banner } from '@/home/blocks';
import { nextStep, NextStepCard, NextStepSkeleton } from '@/home/next-step';
import { ADMIN_FEE, COMPANY, HOW_IT_WORKS, PROMISES } from '@/lib/company';
import { eligibilityFor } from '@/lib/eligibility';
import { absoluteApiUrl, ATHLETE_PORTAL_URL } from '@/lib/config';
import { date, daysUntil, money } from '@/lib/format';
import { callSupport, emailSupport, GUIDES, openGuide, whatsappSupport } from '@/lib/links';
import type { Application, Award, CatalogProgram, CatalogStats, CatalogUniversity, Envelope, MeResponse, Page } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { useShortlist } from '@/lib/shortlist';
import { ProgrammeCard, UniversityCard } from '@/ui/cards';
import { UniversityMark } from '@/ui/crest';
import { Carousel, PressableScale, Reveal, Shimmer, useCountUp } from '@/ui/motion';
import { Display, Eyebrow, Text } from '@/ui/text';
import { MembershipPromo, type MembershipView } from '@/membership/promo';
import { AthleteCardHero, CAMPUS_PHOTO, CampusBackdrop, FinalCall, INTAKE, SgfiBand, WhoIsBehind } from '@/home/web-sections';
import { colors, fonts, radius, shadow, space } from '@/ui/theme';

type IconName = ComponentProps<typeof Ionicons>['name'];
const LOGO = require('../../assets/icon.png');
const HERO_H = 460;
/** Deep crimson for the Home header: calmer on the eyes than the brand red used for buttons. */
const HERO_RED = '#9b1c24';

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
  const ms = useApi<MembershipView>(authed ? '/marketing/membership' : null);
  const all = [stats, programs, unis, ...(authed ? [me, apps, awards, envelopes, ms] : [])];
  const [pulling, setPulling] = useState(false);

  const scrollY = useSharedValue(0);
  // Bottom of the hero: the visitor's athlete-card hero is taller than the athlete's own.
  const heroEnd = useSharedValue(HERO_H);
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
      setStatusBarStyle('light', true);
      return () => setStatusBarStyle('dark', true);
    }, [pastHero]),
  );
  useAnimatedReaction(
    () => scrollY.value > heroEnd.value - 160,
    (now, before) => {
      if (now !== before) runOnJS(setPastHero)(now);
    },
  );
  const heroText = useAnimatedStyle(() => ({ opacity: 1 }));
  // Visitors' hero is long and busy, so the bar fills as soon as it scrolls; athletes' fills as the photo leaves.
  const visitor = !authed;
  const barBg = useAnimatedStyle(
    () => ({
      opacity: visitor
        ? interpolate(scrollY.value, [8, 64], [0, 1], Extrapolation.CLAMP)
        : interpolate(scrollY.value, [heroEnd.value - 220, heroEnd.value - 120], [0, 1], Extrapolation.CLAMP),
    }),
    [visitor],
  );
  const barLight = useAnimatedStyle(() => ({ opacity: 1 }));
  const barDark = useAnimatedStyle(() => ({ opacity: 0 }));

  const openCount = useCountUp(stats.data?.openPrograms);
  const seats = useCountUp(stats.data?.seatsLeft);
  const value = useCountUp(stats.data?.availableValueInr, 1500);
  const cardW = Math.min(width - space.lg * 2 - 28, 420);
  const items = programs.data?.items ?? [];
  const soonest = items
    .map((p) => p.applicationClosesAt)
    .filter((d): d is string => !!d)
    .sort()[0];
  const firstName = me.data?.profile.firstName;
  const step = me.data && apps.data && awards.data && envelopes.data ? nextStep(me.data, apps.data.items, awards.data, envelopes.data) : null;
  const go = (href: Href | 'portal') => router.push(href === 'portal' ? '/me' : href);

  // Scholarships this athlete can apply for right now (same rules as the server).
  const eligible = me.data ? items.filter((p) => p.isOpen && eligibilityFor(me.data, p).state === 'eligible') : [];

  // Sports: the athlete's own sport first.
  const mineKey = sportKey(me.data?.profile.sports?.primarySport);
  const sports = stats.data?.sports ?? [];
  const mine = mineKey ? sports.find((s) => sportKey(s) === mineKey) : undefined;
  const heroUni = unis.data?.find((u) => u.featured && u.coverImageUrl) ?? unis.data?.find((u) => u.coverImageUrl);
  // A featured university's cover photo, else the LPU campus photo the website uses.
  const heroPhoto = absoluteApiUrl(heroUni?.coverImageUrl) ?? CAMPUS_PHOTO;
  const orderedSports = mine ? [mine, ...sports.filter((s) => s !== mine)] : sports;

  const banners = buildBanners(items, unis.data ?? []);
  // Floating bar: sign up (visitors) or the athlete's urgent next step.
  const floating = !authed
    ? {
        icon: 'person-add' as IconName,
        title: 'Create your free athlete profile',
        sub: 'Mobile number + one-time code · about 5 minutes',
        tone: 'red' as const,
        onPress: () => router.push('/login'),
      }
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
        refreshControl={<RefreshControl refreshing={pulling} onRefresh={refresh} tintColor={colors.ink} progressViewOffset={insets.top + 40} />}
      >
        {!authed ? (
          /* Visitors: the website's draft-card hero over the campus photo (the SGFI seal sits on the card). */
          <View style={st.cardHero} onLayout={(e) => (heroEnd.value = e.nativeEvent.layout.height)}>
            <CampusBackdrop source={heroPhoto} height={insets.top + 620} />
            <View style={{ paddingTop: insets.top + 72, paddingLeft: space.lg + insets.left, paddingRight: space.lg + insets.right, gap: space.lg }}>
              <Reveal index={0}>
                <AthleteCardHero authed={false} flat />
              </Reveal>
            </View>
          </View>
        ) : (
          /* Athletes: campus photo with parallax, ink gradient, greeting, search, live numbers. */
          <View style={[st.hero, { minHeight: HERO_H + insets.top }]} onLayout={(e) => (heroEnd.value = e.nativeEvent.layout.height)}>
            <CampusBackdrop source={heroPhoto} height={insets.top + 560} />
            <HeroMotion top={insets.top} />
            <Animated.View
              style={[
                st.heroInner,
                { paddingTop: insets.top + 84, minHeight: HERO_H + insets.top, paddingLeft: space.lg + insets.left, paddingRight: space.lg + insets.right },
                heroText,
              ]}
            >
              <Reveal index={0}>
                <View style={st.heroPill}>
                  <View style={st.heroRule} />
                  <Text style={st.heroPillText}>{authed && firstName ? `${greeting()}, ${firstName}` : `${INTAKE} intake · registering now`}</Text>
                </View>
                <Text style={st.heroTitle}>
                  {authed ? 'Your next race ' : 'Build your athlete card. '}
                  <Text style={{ color: colors.gold, fontFamily: fonts.extrabold }}>{authed ? 'starts here.' : 'Universities pick from the cards.'}</Text>
                </Text>
                <Text style={st.heroLead}>Find, apply for and track sports scholarships at partner universities across India.</Text>
                <PressableScale
                  onPress={() => router.push({ pathname: '/scholarships', params: { focus: '1' } })}
                  style={st.search}
                  scaleTo={0.985}
                  accessibilityRole="search"
                  accessibilityLabel="Search scholarships"
                >
                  <Ionicons name="search" size={19} color={colors.ink} />
                  <Text style={[st.searchText, { flex: 1 }]}>Search scholarships, universities</Text>
                  <View style={st.searchFilter}>
                    <Ionicons name="options-outline" size={17} color={colors.ink} />
                  </View>
                </PressableScale>
                {orderedSports.length ? (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -space.lg }} contentContainerStyle={st.heroSports}>
                    {orderedSports.slice(0, 10).map((sp) => (
                      <PressableScale
                        key={sp}
                        onPress={() => router.push({ pathname: '/scholarships', params: { sport: sp } })}
                        style={st.heroSport}
                        scaleTo={0.92}
                        accessibilityRole="button"
                        accessibilityLabel={`${sp} scholarships`}
                      >
                        <View style={st.heroSportIcon}>
                          <MaterialCommunityIcons name={sportIcon(sp)} size={24} color={colors.ink} />
                        </View>
                        <Text style={st.heroSportText} numberOfLines={1}>
                          {shortSport(sp)}
                        </Text>
                      </PressableScale>
                    ))}
                  </ScrollView>
                ) : null}
              </Reveal>
              <Reveal index={1}>
                <View style={st.heroStatsRow}>
                  {(stats.data && !stats.data.openPrograms && unis.data?.length
                    ? [
                        [String(unis.data.length), 'Partners'],
                        ['₹0', 'To apply'],
                        ['100%', 'Fees, at most'],
                      ]
                    : [
                        [openCount === undefined ? '–' : String(Math.round(openCount)), 'Open now'],
                        [seats === undefined ? '–' : String(Math.round(seats)), 'Seats left'],
                        [value === undefined ? '–' : money(value, 'INR', true), 'On offer'],
                      ]
                  ).map(([v, l], i) => (
                    <View key={l} style={[st.heroStat, i > 0 && st.heroStatRule]}>
                      <Text style={st.heroStatValue} numberOfLines={1} adjustsFontSizeToFit>
                        {v}
                      </Text>
                      <Text style={st.heroStatLabel}>{l}</Text>
                    </View>
                  ))}
                </View>
                {items.length ? <HeroDeck items={items} /> : null}
              </Reveal>
              <Reveal index={2}>
                <View style={st.heroActions}>
                  {!authed ? (
                    <PressableScale
                      onPress={() => router.push('/login')}
                      style={[st.heroCta, { flex: 1 }]}
                      accessibilityRole="button"
                      accessibilityLabel="Create your athlete profile"
                    >
                      <Text style={st.heroCtaText}>Register free</Text>
                      <Ionicons name="arrow-forward" size={18} color={colors.brand600} />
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
                <Text style={st.heroTrust}>Free to apply · Pay only after approval · Verified universities</Text>
              </Reveal>
            </Animated.View>
          </View>
        )}

        <View style={st.sheet}>
          {authed ? (
            <Reveal index={1}>
              <SgfiBand />
            </Reveal>
          ) : null}
          {authed ? (
            <Reveal index={2}>
              {step ? <NextStepCard step={step} onPortal={() => WebBrowser.openBrowserAsync(ATHLETE_PORTAL_URL)} /> : <NextStepSkeleton />}
            </Reveal>
          ) : null}

          {authed && ms.data && !ms.data.member ? (
            <Reveal index={3}>
              <MembershipPromo m={ms.data} />
            </Reveal>
          ) : null}

          {banners.length ? (
            <Reveal index={4} style={{ marginHorizontal: -space.lg }}>
              <Banners items={banners} />
            </Reveal>
          ) : null}

          <Reveal index={4}>
            <SavingsCalculator onApply={() => router.push({ pathname: '/scholarships', params: { view: 'universities' } })} />
          </Reveal>

          <Reveal index={5}>
            <View style={st.shortcuts}>
              {stats.data && !stats.data.openPrograms ? (
                <Tile
                  icon="paper-plane"
                  title="Apply here"
                  sub="Free, any university"
                  colors={[colors.brand600, '#7f1218']}
                  onPress={() => router.push({ pathname: '/scholarships', params: { view: 'universities' } })}
                />
              ) : (
                <Tile
                  icon="trophy"
                  title="Scholarships"
                  value={stats.data ? String(stats.data.openPrograms) : undefined}
                  sub={stats.data ? 'open now' : 'Browse all'}
                  colors={[colors.brand600, '#7f1218']}
                  onPress={() => router.push('/scholarships')}
                />
              )}
              <Tile
                icon="school"
                title="Universities"
                value={stats.data ? String(stats.data.universities) : undefined}
                sub={stats.data ? `partner${stats.data.universities === 1 ? '' : 's'}` : 'Partners'}
                colors={['#4c1d95', '#1e2540']}
                onPress={() => router.push({ pathname: '/scholarships', params: { view: 'universities' } })}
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
              <Rail
                data={eligible}
                keyOf={(p) => p.id}
                render={(p) => <MiniProgramme p={p} eligible onAction={() => router.push({ pathname: '/apply/[programId]', params: { programId: p.id } })} />}
              />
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
              title={items.length || programs.loading ? 'Open now' : 'Apply now'}
              style={{ paddingHorizontal: space.lg }}
              badge={soonest && daysUntil(soonest) > 0 ? `Closes in ${daysUntil(soonest)} days` : undefined}
              more={{ label: 'See all', onPress: () => router.push(items.length ? '/scholarships' : { pathname: '/scholarships', params: { view: 'universities' } }) }}
            />
            {items.length ? (
              <Carousel data={items} itemWidth={cardW} inset={space.lg} keyOf={(p) => p.id} renderItem={(p) => <ProgrammeCard p={p} fill />} />
            ) : programs.loading ? (
              <View style={{ paddingHorizontal: space.lg }}>
                <Shimmer style={{ height: 300, borderRadius: radius.lg }} />
              </View>
            ) : (
              <View style={{ gap: space.md }}>
                <Text style={[st.muted, { paddingHorizontal: space.lg }]}>
                  {`No scholarship is listed yet. Apply directly to any of our ${unis.data?.length || 'partner'} universities: free, no ID documents now.`}
                </Text>
                {unis.data?.length ? (
                  <Carousel
                    data={[...unis.data].sort((x, y) => Number(y.featured) - Number(x.featured) || x.name.localeCompare(y.name)).slice(0, 10)}
                    itemWidth={Math.min(width * 0.62, 260)}
                    inset={space.lg}
                    keyOf={(u) => u.id}
                    renderItem={(u) => (
                      <View style={st.applyCard}>
                        <Pressable onPress={() => router.push({ pathname: '/university/[slug]', params: { slug: u.slug } })} style={st.applyCardTop} accessibilityRole="link">
                          <UniversityMark u={u} size={44} />
                          <Text style={st.applyCardName} numberOfLines={2}>
                            {u.name}
                          </Text>
                        </Pressable>
                        <Text style={st.applyCardTag}>{u.featured ? '★ Featured partner' : 'Partner university'}</Text>
                        <Pressable
                          onPress={() => router.push({ pathname: '/apply-university/[slug]', params: { slug: u.slug } })}
                          style={({ pressed }) => [st.applyCardBtn, pressed && { opacity: 0.85 }]}
                          accessibilityRole="button"
                          accessibilityLabel={`Apply here to ${u.name}`}
                        >
                          <Text style={st.applyCardBtnText}>Apply here</Text>
                          <Ionicons name="arrow-forward" size={15} color={colors.chalk} />
                        </Pressable>
                      </View>
                    )}
                  />
                ) : null}
              </View>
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

          <Reveal index={8}>
            <SectionHead title="Guides" more={{ label: 'See all', onPress: () => router.push('/about') }} />
            <View style={st.guides}>
              {GUIDES.slice(0, 3).map((g) => (
                <Pressable
                  key={g.slug}
                  onPress={() => openGuide(g.slug)}
                  style={({ pressed }) => [st.guide, pressed && { opacity: 0.85 }]}
                  accessibilityRole="link"
                >
                  <Ionicons name="book-outline" size={20} color={colors.brand600} />
                  <Text style={st.guideText} numberOfLines={2}>
                    {g.title}
                  </Text>
                  <Ionicons name="chevron-forward" size={18} color={colors.slate400} />
                </Pressable>
              ))}
            </View>
          </Reveal>

          {unis.data?.length ? (
            <Reveal index={8} style={{ marginHorizontal: -space.lg }}>
              <SectionHead
                title="Partner universities"
                style={{ paddingHorizontal: space.lg }}
                more={{ label: 'See all', onPress: () => router.push({ pathname: '/scholarships', params: { view: 'universities' } }) }}
              />
              {unis.data.some((u) => u.coverImageUrl) ? (
                <Carousel data={unis.data} itemWidth={cardW} inset={space.lg} keyOf={(u) => u.id} renderItem={(u) => <UniversityCard u={u} fill />} />
              ) : (
                <View style={st.uniGrid}>
                  {[...unis.data]
                    .sort((a, b) => Number(b.featured) - Number(a.featured) || a.name.localeCompare(b.name))
                    .slice(0, 8)
                    .map((u) => (
                      <Pressable
                        key={u.id}
                        onPress={() => router.push({ pathname: '/university/[slug]', params: { slug: u.slug } })}
                        style={({ pressed }) => [st.uniBadge, pressed && { opacity: 0.85 }]}
                        accessibilityRole="link"
                        accessibilityLabel={u.name}
                      >
                        <UniversityMark u={u} size={34} />
                        <Text style={st.uniBadgeName} numberOfLines={2}>
                          {u.name}
                        </Text>
                      </Pressable>
                    ))}
                </View>
              )}
            </Reveal>
          ) : null}

          <Reveal index={9}>
            <SectionHead title="Why athletes trust us" />
            <View style={st.trust}>
              {PROMISES.map((p, i) => (
                <View key={p.title} style={st.trustItem}>
                  <Ionicons
                    name={(['ribbon-outline', 'eye-outline', 'key-outline', 'lock-closed-outline'] as IconName[])[i] ?? 'checkmark-circle-outline'}
                    size={24}
                    color={colors.accent700}
                  />
                  <Text style={st.trustTitle}>{p.title}</Text>
                  <Text style={st.trustText}>{p.text}</Text>
                </View>
              ))}
            </View>
          </Reveal>

          <Reveal index={9}>
            <WhoIsBehind universities={unis.data?.length} />
          </Reveal>

          <Reveal index={10}>
            <FinalCall authed={authed} />
          </Reveal>

          <Reveal index={10}>
            <View style={st.help}>
              <View style={st.helpHead}>
                <View style={{ flex: 1 }}>
                  <View style={st.helpLive}>
                    <View style={st.helpDot} />
                    <Text style={st.helpLiveText}>Real people · Mon–Sat, 10 AM–6 PM</Text>
                  </View>
                  <Text style={[st.sectionTitleText, { marginTop: space.md }]}>Need help? Talk to our athlete team</Text>
                </View>
                <View style={st.helpMedal}>
                  <Ionicons name="headset-outline" size={26} color={colors.brand600} />
                </View>
              </View>
              <Text style={st.helpText}>Questions about eligibility, documents, fees or your application. We reply the same working day.</Text>
              <View style={st.helpRow}>
                <HelpAction icon="call-outline" label="Call" tint={colors.ink} onPress={callSupport} />
                <HelpAction icon="logo-whatsapp" label="WhatsApp" tint={colors.ink} onPress={whatsappSupport} />
                <HelpAction icon="mail-outline" label="Email" tint={colors.ink} onPress={() => emailSupport()} />
              </View>
              <PressableScale onPress={() => router.push('/contact')} style={st.helpMore} accessibilityRole="link" accessibilityLabel="All ways to reach us">
                <Text style={st.helpMoreText}>All ways to reach us</Text>
                <Ionicons name="arrow-forward" size={14} color={colors.brand600} />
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
        <BarIcon
          name="search"
          onPress={() => router.push({ pathname: '/scholarships', params: { focus: '1' } })}
          light={barLight}
          dark={barDark}
          label="Search"
        />
        <BarIcon name="help-circle-outline" onPress={() => router.push('/contact')} light={barLight} dark={barDark} label="Help" />
        {status === 'authenticated' ? (
          <Pressable
            onPress={() => router.push('/profile')}
            hitSlop={6}
            style={[st.barBtn, st.center]}
            accessibilityRole="button"
            accessibilityLabel="My profile"
          >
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

/** Flat shortcut: outline icon in a soft circle, count badge, label underneath. */
function Tile({
  icon,
  title,
  sub,
  value,
  onPress,
}: {
  icon: IconName;
  title: string;
  sub: string;
  value?: string;
  colors?: [string, string];
  onPress: () => void;
}) {
  return (
    <PressableScale
      onPress={onPress}
      style={st.short}
      scaleTo={0.94}
      accessibilityRole="button"
      accessibilityLabel={value ? `${title}, ${value} ${sub}` : `${title}, ${sub}`}
    >
      <View style={st.shortRing}>
        <Ionicons name={`${icon}-outline` as IconName} size={26} color={colors.ink} />
      </View>
      {value ? (
        <View style={st.shortCount}>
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
      <View style={st.helpBtnIcon}>
        <Ionicons name={icon} size={18} color={tint} />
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
        <Text style={st.sectionTitleText}>{title}</Text>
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
  guides: { gap: space.sm },
  guide: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    backgroundColor: colors.chalk,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    padding: space.md,
  },
  guideText: { flex: 1, fontSize: 14.5, lineHeight: 20, fontFamily: fonts.semibold, color: colors.ink },
  heroPhotoWrap: { position: 'absolute', top: 0, left: 0, right: 0 },
  sectionTitleText: { fontSize: 21, lineHeight: 26, fontFamily: fonts.extrabold, color: colors.ink, letterSpacing: -0.5 },
  heroTitle: { fontSize: 34, lineHeight: 39, fontFamily: fonts.extrabold, color: colors.chalk, letterSpacing: -1, marginTop: space.md },
  heroLead: { fontSize: 15, lineHeight: 22, color: 'rgba(255,253,248,0.85)', marginTop: space.sm, marginBottom: space.lg },
  heroSports: { paddingHorizontal: space.lg, gap: space.md, paddingTop: space.lg },
  heroSport: { width: 64, alignItems: 'center', gap: 6 },
  heroSportIcon: { width: 56, height: 56, borderRadius: 16, backgroundColor: colors.chalk, alignItems: 'center', justifyContent: 'center' },
  heroSportText: { fontSize: 11.5, fontFamily: fonts.bold, color: colors.chalk },
  heroStatsRow: {
    flexDirection: 'row',
    paddingVertical: space.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,253,248,0.25)',
  },
  heroStat: { flex: 1, paddingHorizontal: space.md },
  heroStatRule: { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: 'rgba(255,253,248,0.25)' },
  heroStatValue: { fontSize: 22, fontFamily: fonts.extrabold, color: colors.chalk, letterSpacing: -0.5 },
  heroStatLabel: { fontSize: 11.5, color: 'rgba(255,253,248,0.75)', marginTop: 2, fontFamily: fonts.medium },
  shortcuts: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: colors.chalk,
    borderRadius: 18,
    paddingVertical: space.lg,
    paddingHorizontal: space.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
  short: { width: '25%', alignItems: 'center' },
  shortRing: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: colors.paper,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shortCount: {
    position: 'absolute',
    top: 0,
    right: 14,
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.brand600,
    borderWidth: 2,
    borderColor: colors.chalk,
  },
  shortCountText: { fontSize: 11.5, fontFamily: fonts.black, color: colors.chalk },
  shortTitle: { fontSize: 12.5, fontFamily: fonts.extrabold, color: colors.ink, marginTop: 8 },
  shortSub: { fontSize: 11, color: colors.slate500, marginTop: 1 },
  shortlist: {
    backgroundColor: colors.chalk,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    overflow: 'hidden',
    ...shadow,
  },
  slRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, paddingVertical: 14 },
  slRule: { borderTopWidth: 1, borderTopColor: colors.line },
  slName: { fontSize: 15, fontWeight: '800', color: colors.ink },
  slSub: { fontSize: 12.5, color: colors.slate500, marginTop: 2 },
  slDays: { backgroundColor: colors.ink, borderRadius: radius.xs, paddingHorizontal: 8, paddingVertical: 4 },
  slDaysText: { color: colors.chalk, fontSize: 12, fontWeight: '800' },
  center: { alignItems: 'center', justifyContent: 'center' },
  hero: { backgroundColor: HERO_RED, overflow: 'hidden' },
  cardHero: { backgroundColor: HERO_RED, overflow: 'hidden', paddingBottom: space.xxl },
  heroInner: { justifyContent: 'flex-end', paddingBottom: 56, gap: space.lg },
  heroPill: { flexDirection: 'row', alignItems: 'center', gap: 10, alignSelf: 'flex-start' },
  heroRule: { width: 22, height: 2, borderRadius: 1, backgroundColor: colors.gold },
  heroDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.accent300 },
  heroPillText: { fontSize: 11.5, fontFamily: fonts.extrabold, color: colors.gold, letterSpacing: 2, textTransform: 'uppercase' },
  heroActions: { flexDirection: 'row', gap: space.sm },
  heroGhost: {
    minWidth: 54,
    minHeight: 54,
    borderRadius: 12,
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    backgroundColor: 'rgba(255,253,248,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,253,248,0.35)',
  },
  heroGhostText: { fontSize: 15, fontFamily: fonts.extrabold, color: colors.chalk },
  heroTrust: { fontSize: 12, fontFamily: fonts.medium, color: 'rgba(255,253,248,0.75)', marginTop: space.md },
  scoreboard: { flexDirection: 'row', gap: space.sm },
  heroStats: { fontSize: 13, fontFamily: fonts.bold, color: colors.ink, marginTop: -4 },
  score: {
    flex: 1,
    paddingVertical: space.md,
    paddingHorizontal: space.md,
    borderRadius: 16,
    backgroundColor: 'rgba(255,253,248,0.07)',
    borderWidth: 1,
    borderColor: 'rgba(255,253,248,0.12)',
  },
  heroCta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: colors.chalk,
    minHeight: 54,
    borderRadius: 12,
    paddingHorizontal: 20,
  },
  heroCtaText: { color: colors.brand600, fontSize: 16, fontFamily: fonts.extrabold },
  sheet: { backgroundColor: colors.paper, paddingHorizontal: space.lg, paddingTop: space.xl, gap: space.xxl },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    height: 52,
    borderRadius: 12,
    backgroundColor: colors.chalk,
    paddingLeft: space.lg,
    paddingRight: 6,
  },
  searchFilter: { width: 40, height: 40, borderRadius: 10, backgroundColor: colors.paper, alignItems: 'center', justifyContent: 'center' },
  searchText: { fontSize: 15, color: colors.slate500 },
  sport: { width: 82, alignItems: 'center', gap: 8 },
  sportIcon: {
    width: 64,
    height: 64,
    borderRadius: radius.lg,
    backgroundColor: colors.chalk,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    ...shadow,
  },
  sportText: { fontSize: 12, fontWeight: '600', color: colors.ink, textAlign: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm + 2 },
  sectionHead: { flexDirection: 'row', alignItems: 'flex-end', gap: space.md, marginBottom: space.md },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    backgroundColor: colors.brand50,
    borderRadius: radius.xs,
    paddingHorizontal: 6,
    paddingVertical: 3,
  },
  more: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingBottom: 4 },
  moreText: { fontSize: 14, fontWeight: '700', color: colors.ink },
  muted: { color: colors.slate500, fontSize: 14 },
  applyCard: { flex: 1, backgroundColor: colors.chalk, borderRadius: 18, padding: space.md, gap: space.sm, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line, ...shadow },
  applyCardTop: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 52 },
  applyCardName: { flex: 1, fontSize: 15, fontFamily: fonts.extrabold, color: colors.ink, lineHeight: 19 },
  applyCardTag: { fontSize: 11.5, fontFamily: fonts.bold, color: colors.slate500, letterSpacing: 0.3 },
  applyCardBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: colors.brand600, borderRadius: 999, paddingVertical: 10, marginTop: 'auto' },
  applyCardBtnText: { fontSize: 14, fontFamily: fonts.extrabold, color: colors.chalk },
  applyDirect: {
    marginHorizontal: space.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    backgroundColor: colors.chalk,
    borderRadius: 18,
    padding: space.lg,
    borderWidth: 1.5,
    borderColor: colors.brand600,
  },
  applyIcon: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.brand600, alignItems: 'center', justifyContent: 'center' },
  applyTitle: { fontSize: 15.5, fontFamily: fonts.extrabold, color: colors.ink, lineHeight: 20 },
  applyText: { fontSize: 13, color: colors.slate600, marginTop: 3, lineHeight: 18 },
  uniGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, paddingHorizontal: space.lg },
  uniBadge: {
    width: '48.8%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    backgroundColor: colors.chalk,
    borderRadius: 14,
    padding: space.sm,
    minHeight: 62,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
  uniBadgeName: { flex: 1, fontSize: 12.5, fontFamily: fonts.bold, color: colors.ink, lineHeight: 16 },
  stepCard: {
    flex: 1,
    backgroundColor: colors.chalk,
    borderRadius: radius.lg,
    padding: space.xl,
    minHeight: 230,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    ...shadow,
  },
  stepTitle: { fontSize: 18, fontWeight: '800', color: colors.ink, marginTop: space.sm },
  stepText: { fontSize: 14, color: colors.slate600, lineHeight: 20, marginTop: 6 },
  trust: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  trustItem: { flexBasis: '47%', flexGrow: 1, gap: 6, paddingTop: space.md, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.lineStrong },
  trustTitle: { fontSize: 14.5, fontWeight: '800', color: colors.ink, lineHeight: 19 },
  trustText: { fontSize: 13, color: colors.slate600, lineHeight: 18 },
  help: { borderRadius: 18, padding: space.lg, backgroundColor: colors.chalk, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  helpHead: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  helpLive: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    backgroundColor: colors.accent50,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  helpDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.accent600 },
  helpLiveText: { fontSize: 11, fontFamily: fonts.bold, color: colors.accent700 },
  helpMedal: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.brand50, alignItems: 'center', justifyContent: 'center' },
  helpMore: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: space.md, paddingVertical: 8 },
  helpMoreText: { fontSize: 13.5, fontFamily: fonts.bold, color: colors.brand600 },
  helpBtnIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.chalk,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
  helpText: { color: colors.slate600, fontSize: 13.5, marginTop: space.sm, lineHeight: 19 },
  helpRow: { flexDirection: 'row', gap: space.sm, marginTop: space.lg },
  helpBtn: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.paper,
    borderRadius: 14,
    paddingVertical: space.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },

  helpBtnText: { fontSize: 13, fontFamily: fonts.bold, color: colors.ink },
  footer: { fontSize: 12, color: colors.slate500, textAlign: 'center' },
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingBottom: 8,
  },
  barBg: { backgroundColor: HERO_RED },
  barLogo: { width: 34, height: 34, borderRadius: radius.sm },
  barTitle: { fontSize: 11, fontFamily: 'Archivo_800ExtraBold', textTransform: 'uppercase', letterSpacing: 1.4 },
  barTitleOver: { position: 'absolute', left: 0, top: 0 },
  barBtn: { width: 40, height: 40 },
});
