/**
 * Sponsored university cards ("Featured universities" row) and the small corner pop-up on Home. Staff set them up in
 * the staff portal (Growth → Sponsored cards). Paid ones always carry the "Sponsored" tag. Views count once per device
 * a day; a closed pop-up stays hidden for 3 days on this device.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useRouter, type Href } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { useReducedMotion, useSharedValue, useAnimatedStyle, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { SPONSORED_POPUP_SNOOZE_DAYS, sponsoredAppPath, type SponsoredFeed, type SponsoredItem } from '@aci/contracts';
import { api } from '@/lib/api';
import { absoluteApiUrl } from '@/lib/config';
import { useApi } from '@/lib/use-api';
import { PressableScale } from '@/ui/motion';
import { Text } from '@/ui/text';
import { colors, fonts, space } from '@/ui/theme';

const VIEWER_KEY = 'aci.sponsored.viewer';
const SNOOZE_KEY = 'aci.sponsored.snooze';

let viewerId: Promise<string> | null = null;
/** A random id this device keeps for counting (no personal data), so one phone counts once a day. */
function viewer(): Promise<string> {
  viewerId ??= AsyncStorage.getItem(VIEWER_KEY)
    .then(async (v) => {
      if (v) return v;
      const id = 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0;
        return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
      });
      await AsyncStorage.setItem(VIEWER_KEY, id);
      return id;
    })
    .catch(() => '00000000-0000-4000-8000-000000000000');
  return viewerId;
}

const seen = new Set<string>();
/** Counts a view (once per app session; the server keeps it to once a day) or a click. Never throws. */
export function track(id: string, event: 'view' | 'click') {
  if (event === 'view') {
    if (seen.has(id)) return;
    seen.add(id);
  }
  void viewer()
    .then((v) => api(`/marketing/sponsored/${id}/event`, { method: 'POST', body: { event, viewer: v } }))
    .catch(() => undefined);
}

/** Cards and the pop-up for this athlete's sport (visitors: the ones aimed at everyone). */
export function useSponsored(sport: string | null | undefined) {
  return useApi<SponsoredFeed>('/marketing/sponsored/feed', { surface: 'APP', sport: sport ?? undefined });
}

function useOpen() {
  const router = useRouter();
  return (i: SponsoredItem) => {
    const path = sponsoredAppPath(i);
    track(i.id, 'click');
    if (path) router.push(path as Href);
  };
}

function Logo({ uri, size, radius = 10 }: { uri: string | null; size: number; radius?: number }) {
  const src = absoluteApiUrl(uri);
  return (
    <View style={[st.logo, { width: size, height: size, borderRadius: radius }]}>
      {src ? <Image source={src} style={{ width: size - 8, height: size - 8 }} contentFit="contain" /> : <Ionicons name="school" size={size * 0.48} color={colors.brand600} />}
    </View>
  );
}

function SponsoredTag({ dark }: { dark?: boolean }) {
  return (
    <View style={[st.tag, dark && st.tagDark]}>
      <Text style={[st.tagText, dark && { color: colors.onInk }]}>Sponsored</Text>
    </View>
  );
}

function sportLine(i: SponsoredItem) {
  if (i.subline) return i.subline;
  return i.sports.length ? i.sports.slice(0, 2).map((s) => s.split(' (')[0]).join(' · ') : 'All sports';
}

// ---------------------------------------------------------------------------------------------- carousel
/** "Featured universities": 1 to 4 dark cards, swipe sideways. */
export function SponsoredCarousel({ items }: { items: SponsoredItem[] }) {
  const { width } = useWindowDimensions();
  const open = useOpen();
  const w = items.length > 1 ? Math.min(width - space.lg * 2 - 40, 340) : Math.min(width - space.lg * 2, 520);
  const [page, setPage] = useState(0);

  useEffect(() => {
    items.forEach((i, n) => n === 0 && track(i.id, 'view'));
  }, [items]);
  if (!items.length) return null;
  const paid = items.some((i) => i.sponsored);

  return (
    <View>
      <View style={st.head}>
        <Text style={st.headTitle}>Featured universities</Text>
        {paid ? <SponsoredTag /> : null}
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={w + space.md}
        decelerationRate="fast"
        disableIntervalMomentum
        contentContainerStyle={{ paddingHorizontal: space.lg, gap: space.md }}
        onMomentumScrollEnd={(e) => {
          const p = Math.round(e.nativeEvent.contentOffset.x / (w + space.md));
          setPage(p);
          if (items[p]) track(items[p].id, 'view');
        }}
      >
        {items.map((i) => (
          <PressableScale key={i.id} onPress={() => open(i)} style={[st.card, { width: w }]} scaleTo={0.98} accessibilityRole="button" accessibilityLabel={`${i.sponsored ? 'Sponsored. ' : ''}${i.universityName ?? ''}. ${i.headline}. ${i.ctaLabel}`}>
            <View style={st.cardTop}>
              <Logo uri={i.logoUrl} size={46} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={st.cardName} numberOfLines={1}>
                  {i.universityName ?? 'Alumni Connect India'}
                </Text>
                <Text style={st.cardHeadline} numberOfLines={1}>
                  {i.headline}
                </Text>
              </View>
            </View>
            <View style={st.cardBottom}>
              <Text style={st.cardSports} numberOfLines={1}>
                {sportLine(i).toUpperCase()}
              </Text>
              <View style={st.cta}>
                <Text style={st.ctaText}>{i.ctaLabel}</Text>
              </View>
            </View>
          </PressableScale>
        ))}
      </ScrollView>
      {items.length > 1 ? (
        <View style={st.dots}>
          {items.map((i, n) => (
            <View key={i.id} style={[st.dot, n === page && st.dotOn]} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

// ---------------------------------------------------------------------------------------------- pop-up
async function snoozed(id: string) {
  try {
    const raw = await AsyncStorage.getItem(SNOOZE_KEY);
    const m = raw ? (JSON.parse(raw) as Record<string, number>) : {};
    return (m[id] ?? 0) > Date.now();
  } catch {
    return false;
  }
}
async function snooze(id: string) {
  try {
    const raw = await AsyncStorage.getItem(SNOOZE_KEY);
    const m = raw ? (JSON.parse(raw) as Record<string, number>) : {};
    const now = Date.now();
    for (const k of Object.keys(m)) if (m[k] < now) delete m[k];
    m[id] = now + SPONSORED_POPUP_SNOOZE_DAYS * 86_400_000;
    await AsyncStorage.setItem(SNOOZE_KEY, JSON.stringify(m));
  } catch {
    // Not remembered: it simply shows again next time.
  }
}

/**
 * Small chip in the bottom-right corner: slides in after a moment and bounces once (still for people who turn motion
 * off). Tap opens the full card; ✕ hides it for 3 days on this device. `bottom` keeps it above the floating bar.
 */
export function SponsoredPopup({ item, bottom }: { item: SponsoredItem | null; bottom: number }) {
  const open = useOpen();
  const reduced = useReducedMotion();
  const [mode, setMode] = useState<'hidden' | 'chip' | 'open'>('hidden');
  const x = useSharedValue(reduced ? 0 : 160);
  const y = useSharedValue(0);
  const shown = useRef<string | null>(null);

  useEffect(() => {
    let alive = true;
    if (!item) {
      setMode('hidden');
      return;
    }
    if (shown.current === item.id) return;
    void snoozed(item.id).then((s) => {
      if (!alive || s) return;
      shown.current = item.id;
      setMode('chip');
      track(item.id, 'view');
      if (!reduced) {
        x.value = 160;
        x.value = withDelay(1200, withSpring(0, { damping: 16, stiffness: 140 }));
        y.value = withDelay(2100, withSequence(withTiming(-9, { duration: 180 }), withTiming(0, { duration: 160 }), withTiming(-3, { duration: 120 }), withTiming(0, { duration: 120 })));
      }
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item?.id]);

  const anim = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }, { translateY: y.value }] }));
  if (!item || mode === 'hidden') return null;
  const close = () => {
    setMode('hidden');
    void snooze(item.id);
  };

  if (mode === 'open') {
    return (
      <View style={[st.popWrap, { bottom }]} pointerEvents="box-none">
        <View style={st.pop}>
          <View style={st.popHead}>
            <Logo uri={item.logoUrl} size={40} />
            <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
              <Text style={st.popUni} numberOfLines={1}>
                {item.universityName ?? 'Alumni Connect India'}
              </Text>
              {item.sponsored ? <SponsoredTag /> : null}
            </View>
          </View>
          <Text style={st.popTitle} numberOfLines={3}>
            {item.headline}
          </Text>
          {item.subline ? (
            <Text style={st.popSub} numberOfLines={2}>
              {item.subline}
            </Text>
          ) : null}
          <PressableScale onPress={() => open(item)} style={st.popCta} scaleTo={0.97} accessibilityRole="button" accessibilityLabel={item.ctaLabel}>
            <Text style={st.popCtaText}>{item.ctaLabel}</Text>
          </PressableScale>
          <PressableScale onPress={close} hitSlop={10} style={st.popClose} accessibilityRole="button" accessibilityLabel="Close">
            <Ionicons name="close" size={15} color={colors.ink} />
          </PressableScale>
        </View>
      </View>
    );
  }

  return (
    <Animated.View style={[st.chipWrap, { bottom }, anim]} pointerEvents="box-none">
      <PressableScale onPress={() => setMode('open')} style={st.chip} scaleTo={0.94} accessibilityRole="button" accessibilityLabel={`${item.sponsored ? 'Sponsored offer from ' : ''}${item.universityName ?? 'Alumni Connect India'}. Open`}>
        <Logo uri={item.logoUrl} size={46} radius={12} />
        {item.sponsored ? <SponsoredTag /> : null}
        <Text style={st.chipCta} numberOfLines={1}>
          {item.ctaLabel.split(' ')[0]} ›
        </Text>
      </PressableScale>
      <PressableScale onPress={close} hitSlop={12} style={st.chipClose} accessibilityRole="button" accessibilityLabel="Close">
        <Ionicons name="close" size={12} color={colors.chalk} />
      </PressableScale>
    </Animated.View>
  );
}

const shadowBig = { shadowColor: '#121110', shadowOpacity: 0.24, shadowRadius: 18, shadowOffset: { width: 0, height: 10 }, elevation: 10 };

const st = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.lg, marginBottom: space.md },
  headTitle: { flex: 1, fontSize: 19, fontFamily: fonts.extrabold, color: colors.ink, letterSpacing: -0.2 },
  tag: { alignSelf: 'flex-start', backgroundColor: colors.paper2, borderRadius: 3, paddingHorizontal: 5, paddingVertical: 2 },
  tagDark: { backgroundColor: 'rgba(243,239,230,0.16)' },
  tagText: { fontFamily: fonts.monoBold, fontSize: 8.5, letterSpacing: 0.8, textTransform: 'uppercase', color: colors.slate600 },
  logo: { backgroundColor: colors.chalk, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  card: { backgroundColor: colors.ink, borderRadius: 16, padding: 14, gap: space.md },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  cardName: { fontSize: 15, fontFamily: fonts.extrabold, color: colors.chalk },
  cardHeadline: { fontSize: 12.5, color: colors.onInkMuted, marginTop: 2 },
  cardBottom: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  cardSports: { flex: 1, fontFamily: fonts.mono, fontSize: 10.5, color: colors.gold },
  cta: { backgroundColor: colors.brand600, borderRadius: 8, paddingHorizontal: 14, height: 36, justifyContent: 'center' },
  ctaText: { fontSize: 13, fontFamily: fonts.extrabold, color: colors.chalk },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 5, marginTop: 10 },
  dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: colors.slate300 },
  dotOn: { width: 18, backgroundColor: colors.ink },

  chipWrap: { position: 'absolute', right: 14 },
  chip: { width: 84, alignItems: 'center', gap: 6, paddingTop: 10, paddingBottom: 8, paddingHorizontal: 8, borderRadius: 16, backgroundColor: colors.chalk, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line, ...shadowBig },
  chipCta: { fontSize: 11.5, fontFamily: fonts.extrabold, color: colors.brand600 },
  chipClose: { position: 'absolute', top: -8, left: -8, width: 24, height: 24, borderRadius: 12, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },

  popWrap: { position: 'absolute', right: 14, left: 14, alignItems: 'flex-end' },
  pop: { width: 260, maxWidth: '100%', backgroundColor: colors.chalk, borderRadius: 18, padding: 14, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line, ...shadowBig },
  popHead: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingRight: 28 },
  popUni: { fontSize: 12, color: colors.slate500 },
  popTitle: { fontSize: 16, fontFamily: fonts.extrabold, color: colors.ink, marginTop: 10, lineHeight: 20 },
  popSub: { fontSize: 12.5, color: colors.slate600, marginTop: 4 },
  popCta: { marginTop: 12, height: 42, borderRadius: 8, backgroundColor: colors.brand600, alignItems: 'center', justifyContent: 'center' },
  popCtaText: { fontSize: 14, fontFamily: fonts.extrabold, color: colors.chalk },
  popClose: { position: 'absolute', top: 10, right: 10, width: 28, height: 28, borderRadius: 14, backgroundColor: colors.paper2, alignItems: 'center', justifyContent: 'center' },
});
