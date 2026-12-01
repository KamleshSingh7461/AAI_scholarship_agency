import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Image } from 'expo-image';
import { Stack, useRouter, type Href } from 'expo-router';
import { useRef, useState, type ComponentProps, type ComponentRef } from 'react';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Display, Eyebrow, Text } from '@/ui/text';
import { colors, fonts, space } from '@/ui/theme';
import { haptic } from '@/ui/toast';

export const ONBOARDED_KEY = 'aci.onboarded.v1';
const LOGO = require('../assets/app-icon.png');

type IconName = ComponentProps<typeof Ionicons>['name'];
const SLIDES: { icon: IconName; eyebrow: string; title: string; body: string; points: string[] }[] = [
  {
    icon: 'search-outline',
    eyebrow: 'Discover',
    title: 'Sports scholarships, all in one place',
    body: 'Browse open scholarships at partner universities with the real value, seats left and deadline.',
    points: ['Filter by your sport', 'See exactly what is covered'],
  },
  {
    icon: 'paper-plane-outline',
    eyebrow: 'Apply',
    title: 'Apply free, from your phone',
    body: 'Build your athlete profile once, upload documents, and apply to any scholarship in a few taps.',
    points: ['No application fee', 'Know instantly if you are eligible'],
  },
  {
    icon: 'ribbon-outline',
    eyebrow: 'Track',
    title: 'From approval to campus',
    body: 'Follow every application, sign your agreements and renew each year, with reminders on WhatsApp.',
    points: ['Pay only after a university approves you', 'Real people to help, Monday to Saturday'],
  },
];

/** First-launch welcome: three clear slides, then log in or explore. Shown once; remembered on the device. */
export default function Welcome() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const ref = useRef<ComponentRef<typeof ScrollView>>(null);
  const [page, setPage] = useState(0);
  const last = page === SLIDES.length - 1;

  const finish = async (to: Href) => {
    haptic('select');
    try {
      await AsyncStorage.setItem(ONBOARDED_KEY, '1');
    } catch {
      // not remembered: the welcome simply shows again next time
    }
    router.replace(to);
  };
  const go = (i: number) => {
    ref.current?.scrollTo({ x: i * width, animated: true });
    setPage(i);
  };
  const onEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => setPage(Math.round(e.nativeEvent.contentOffset.x / width));

  return (
    <View style={[st.wrap, { paddingTop: insets.top + space.md, paddingBottom: insets.bottom + space.lg }]}>
      <Stack.Screen options={{ headerShown: false, gestureEnabled: false }} />
      <View style={st.top}>
        <Animated.View entering={FadeIn.duration(500)} style={st.brand}>
          <Image source={LOGO} style={st.logo} contentFit="contain" />
          <Text style={st.brandText}>Alumni Connect India</Text>
        </Animated.View>
        {!last ? (
          <Pressable onPress={() => finish('/')} hitSlop={10} accessibilityRole="button" accessibilityLabel="Skip">
            <Text style={st.skip}>Skip</Text>
          </Pressable>
        ) : null}
      </View>

      <ScrollView
        ref={ref}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={onEnd}
        style={{ flex: 1 }}
      >
        {SLIDES.map((s, i) => (
          <View key={s.title} style={[st.slide, { width }]}>
            <Animated.View entering={FadeInDown.delay(100 + i * 60).duration(500)} style={st.iconWrap}>
              <View style={st.iconInner}>
                <Ionicons name={s.icon} size={40} color={colors.brand600} />
              </View>
            </Animated.View>
            <Eyebrow color={colors.brand600} style={{ marginTop: space.xl }}>
              {`${i + 1} / ${SLIDES.length} · ${s.eyebrow}`}
            </Eyebrow>
            <Display size={36} style={{ marginTop: space.sm }}>
              {s.title}
            </Display>
            <Text style={st.body}>{s.body}</Text>
            <View style={st.points}>
              {s.points.map((pt) => (
                <View key={pt} style={st.point}>
                  <Ionicons name="checkmark-circle" size={18} color={colors.accent600} />
                  <Text style={st.pointText}>{pt}</Text>
                </View>
              ))}
            </View>
          </View>
        ))}
      </ScrollView>

      <View style={st.bottom}>
        <View style={st.dots}>
          {SLIDES.map((s, i) => (
            <View key={s.title} style={[st.dot, i === page && st.dotOn]} />
          ))}
        </View>
        {last ? (
          <View style={{ gap: space.sm }}>
            <Pressable onPress={() => finish('/login')} style={({ pressed }) => [st.primary, pressed && { opacity: 0.9 }]} accessibilityRole="button">
              <Text style={st.primaryText}>Create free profile</Text>
              <Ionicons name="arrow-forward" size={18} color={colors.chalk} />
            </Pressable>
            <Pressable onPress={() => finish('/')} style={({ pressed }) => [st.secondary, pressed && { opacity: 0.8 }]} accessibilityRole="button">
              <Text style={st.secondaryText}>Explore scholarships first</Text>
            </Pressable>
          </View>
        ) : (
          <Pressable onPress={() => go(page + 1)} style={({ pressed }) => [st.primary, pressed && { opacity: 0.9 }]} accessibilityRole="button" accessibilityLabel="Next">
            <Text style={st.primaryText}>Next</Text>
            <Ionicons name="arrow-forward" size={18} color={colors.chalk} />
          </Pressable>
        )}
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.chalk },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.lg },
  brand: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  logo: { width: 32, height: 32, borderRadius: 8 },
  brandText: { fontSize: 15, fontFamily: fonts.extrabold, color: colors.ink },
  skip: { fontSize: 15, fontFamily: fonts.bold, color: colors.slate600 },
  slide: { paddingHorizontal: space.xl, justifyContent: 'center' },
  iconWrap: { width: 96, height: 96, borderRadius: 28, backgroundColor: colors.brand50, alignItems: 'center', justifyContent: 'center' },
  iconInner: { width: 68, height: 68, borderRadius: 20, backgroundColor: colors.chalk, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  body: { fontSize: 16, lineHeight: 24, color: colors.slate600, marginTop: space.md },
  points: { marginTop: space.xl, gap: space.md },
  point: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  pointText: { fontSize: 15, fontFamily: fonts.semibold, color: colors.ink },
  bottom: { paddingHorizontal: space.lg, gap: space.lg },
  dots: { flexDirection: 'row', gap: 6, alignSelf: 'center' },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.slate200 },
  dotOn: { width: 22, backgroundColor: colors.brand600 },
  primary: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm, minHeight: 56, borderRadius: 14, backgroundColor: colors.brand600 },
  primaryText: { fontSize: 16, fontFamily: fonts.extrabold, color: colors.chalk },
  secondary: { alignItems: 'center', justifyContent: 'center', minHeight: 52, borderRadius: 14, borderWidth: 1, borderColor: colors.lineStrong },
  secondaryText: { fontSize: 15, fontFamily: fonts.bold, color: colors.ink },
});
