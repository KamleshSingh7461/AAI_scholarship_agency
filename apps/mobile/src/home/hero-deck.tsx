import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { PanResponder, Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { absoluteApiUrl } from '@/lib/config';
import { daysUntil, money } from '@/lib/format';
import type { CatalogProgram } from '@/lib/types';
import { Display, Eyebrow, Text } from '@/ui/text';
import { colors, fonts } from '@/ui/theme';
import { haptic } from '@/ui/toast';

const SLOTS = [
  { x: 0, y: 0, r: 0, s: 1, o: 1, z: 3 },
  { x: 26, y: -8, r: 6, s: 0.94, o: 0.9, z: 2 },
  { x: 48, y: -14, r: 12, s: 0.88, o: 0.75, z: 1 },
];
const GRADS: [string, string][] = [
  [colors.brand600, '#6e1217'],
  ['#1f2a44', '#0d0c0b'],
  ['#0b5e2a', '#0d0c0b'],
];

/**
 * Up to 5 open scholarships, spread across universities: each university's highest-value programme first (biggest
 * first), then the next-best programmes to fill the deck. New partner universities show up here automatically.
 */
function pickDeck(items: CatalogProgram[], max = 5): CatalogProgram[] {
  const open = items.filter((p) => p.isOpen).sort((a, b) => b.benefitsInr.totalValue - a.benefitsInr.totalValue);
  const seen = new Set<string>();
  const firsts = open.filter((p) => !seen.has(p.university.id) && seen.add(p.university.id));
  const rest = open.filter((p) => !firsts.includes(p));
  return [...firsts, ...rest].slice(0, max);
}

/**
 * Hero deck: real open scholarships as a fanned stack of cards that shuffles itself every few seconds (the front card
 * springs to the back). Tap the front card to open it.
 */
export function HeroDeck({ items }: { items: CatalogProgram[] }) {
  const deck = pickDeck(items);
  const [front, setFront] = useState(0);
  const pausedUntil = useRef(0);
  useEffect(() => {
    if (deck.length < 2) return;
    const t = setInterval(() => {
      if (Date.now() > pausedUntil.current) setFront((f) => (f + 1) % deck.length);
    }, 3600);
    return () => clearInterval(t);
  }, [deck.length]);
  // Swipe left / right on the deck to flip cards; touching it pauses the auto-shuffle for a while.
  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy),
      onPanResponderGrant: () => (pausedUntil.current = Date.now() + 9000),
      onPanResponderRelease: (_e, g) => {
        if (Math.abs(g.dx) < 40) return;
        haptic('select');
        setFront((f) => (g.dx < 0 ? f + 1 : f - 1 + deckLen.current) % deckLen.current);
      },
    }),
  ).current;
  const deckLen = useRef(deck.length);
  deckLen.current = Math.max(deck.length, 1);
  if (!deck.length) return null;
  return (
    <View>
      <View style={st.wrap} {...pan.panHandlers}>
        {deck.map((p, i) => {
          const pos = (i - front + deck.length) % deck.length;
          return <DeckCard key={p.id} p={p} pos={pos} grad={GRADS[i % GRADS.length]} />;
        })}
      </View>
      {deck.length > 1 ? (
        <View style={st.hint}>
          <View style={st.dots}>
            {deck.map((p, i) => (
              <View key={p.id} style={[st.dot, i === front && st.dotOn]} />
            ))}
          </View>
          <Text style={st.hintText}>Swipe to explore · tap to open</Text>
        </View>
      ) : null}
    </View>
  );
}

function DeckCard({ p, pos, grad }: { p: CatalogProgram; pos: number; grad: [string, string] }) {
  const router = useRouter();
  const slot = SLOTS[Math.min(pos, SLOTS.length - 1)];
  const x = useSharedValue(slot.x);
  const y = useSharedValue(slot.y);
  const r = useSharedValue(slot.r);
  const sc = useSharedValue(slot.s);
  const o = useSharedValue(slot.o);
  useEffect(() => {
    const cfg = { damping: 15, stiffness: 140, mass: 0.9 };
    x.value = withSpring(slot.x, cfg);
    y.value = withSpring(slot.y, cfg);
    r.value = withSpring(slot.r, cfg);
    sc.value = withSpring(slot.s, cfg);
    o.value = withSpring(slot.o, cfg);
  }, [slot, x, y, r, sc, o]);
  const anim = useAnimatedStyle(() => ({
    opacity: o.value,
    transform: [{ translateX: x.value }, { translateY: y.value }, { rotate: `${r.value}deg` }, { scale: sc.value }],
  }));
  const logo = absoluteApiUrl(p.university.logoUrl);
  const left = p.applicationClosesAt ? daysUntil(p.applicationClosesAt) : null;
  return (
    <Animated.View style={[st.card, { zIndex: slot.z, elevation: slot.z * 4 }, anim]}>
      <Pressable
        disabled={pos !== 0}
        onPress={() => router.push({ pathname: '/programme/[id]', params: { id: p.id } })}
        style={{ flex: 1 }}
        accessibilityRole="link"
        accessibilityLabel={`${p.name}, worth ${money(p.benefitsInr.totalValue)}`}
      >
        <LinearGradient colors={grad} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={st.cardInner}>
          <View style={st.ring} />
          <View style={st.topRow}>
            <View style={st.logo}>{logo ? <Image source={logo} style={{ width: 26, height: 26 }} contentFit="contain" /> : null}</View>
            <View style={{ flex: 1 }}>
              <Text style={st.uni} numberOfLines={1}>
                {p.university.shortName || p.university.name}
              </Text>
              <Eyebrow color="rgba(255,253,248,0.7)" style={{ fontSize: 9 }}>
                Scholarship · {p.durationYears} yrs
              </Eyebrow>
            </View>
            {left !== null && left >= 0 ? (
              <View style={st.chip}>
                <Ionicons name="time-outline" size={11} color={colors.ink} />
                <Text style={st.chipText}>{left}d left</Text>
              </View>
            ) : null}
          </View>
          <Display size={40} color={colors.gold} style={{ marginTop: 14 }}>
            {money(p.benefitsInr.totalValue, 'INR', true)}
          </Display>
          <Text style={st.name} numberOfLines={1}>
            {p.name}
          </Text>
          <View style={st.foot}>
            <Text style={st.footText}>{p.seatsLeft !== null ? `${p.seatsLeft} seats left` : 'Open now'}</Text>
            <View style={st.go}>
              <Ionicons name="arrow-forward" size={14} color={colors.ink} />
            </View>
          </View>
        </LinearGradient>
      </Pressable>
    </Animated.View>
  );
}

const st = StyleSheet.create({
  wrap: { height: 188, marginTop: 30, marginRight: 48 },
  hint: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 },
  hintText: { fontSize: 11, fontFamily: fonts.semibold, color: 'rgba(255,253,248,0.6)' },
  dots: { flexDirection: 'row', gap: 4 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,253,248,0.3)' },
  dotOn: { width: 16, backgroundColor: colors.gold },
  card: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 176,
    borderRadius: 22,
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
  },
  cardInner: { flex: 1, borderRadius: 22, padding: 16, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(255,253,248,0.14)' },
  ring: { position: 'absolute', right: -50, top: -60, width: 170, height: 170, borderRadius: 85, borderWidth: 16, borderColor: 'rgba(255,255,255,0.06)' },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  logo: { width: 36, height: 36, borderRadius: 10, backgroundColor: colors.chalk, alignItems: 'center', justifyContent: 'center' },
  uni: { fontSize: 13.5, fontFamily: fonts.extrabold, color: colors.chalk },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: colors.gold, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 4 },
  chipText: { fontSize: 11, fontFamily: fonts.extrabold, color: colors.ink },
  name: { fontSize: 13, fontFamily: fonts.semibold, color: 'rgba(255,253,248,0.88)', marginTop: 2 },
  foot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 'auto' },
  footText: { fontSize: 12, fontFamily: fonts.bold, color: colors.accent300 },
  go: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.chalk, alignItems: 'center', justifyContent: 'center' },
});
