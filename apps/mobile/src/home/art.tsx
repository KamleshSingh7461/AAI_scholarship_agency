import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState, type ReactNode } from 'react';
import { Text as RNText, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, G, Line, LinearGradient as SvgGradient, Path, Polygon, Rect, Stop, Text as SvgText } from 'react-native-svg';

/**
 * Illustration kit for Home: hand-drawn SVG scenes (trophy, campus, phone with code, rupee coins), plus motion helpers:
 * a light sweep that crosses a card every few seconds, a gentle float, twinkling sparkles and a slow photo zoom.
 */

// ------------------------------------------------------------------------------------------------ motion helpers
/** A diagonal band of light that sweeps across the parent (which must clip: overflow hidden). */
export function Sweep({ delay = 0, every = 4200 }: { delay?: number; every?: number }) {
  const x = useSharedValue(-1);
  useEffect(() => {
    x.value = withDelay(delay, withRepeat(withSequence(withTiming(1, { duration: 1100, easing: Easing.inOut(Easing.quad) }), withTiming(1, { duration: every }), withTiming(-1, { duration: 0 })), -1));
  }, [delay, every, x]);
  const st = useAnimatedStyle(() => ({ transform: [{ translateX: x.value * 260 }, { rotate: '20deg' }] }));
  return (
    <Animated.View pointerEvents="none" style={[s.sweep, st]}>
      <LinearGradient colors={['rgba(255,255,255,0)', 'rgba(255,255,255,0.28)', 'rgba(255,255,255,0)']} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={StyleSheet.absoluteFill} />
    </Animated.View>
  );
}

/** Slow up-and-down bob for an illustration. */
export function Float({ children, style, amount = 5, duration = 2600, delay = 0 }: { children: ReactNode; style?: StyleProp<ViewStyle>; amount?: number; duration?: number; delay?: number }) {
  const y = useSharedValue(0);
  useEffect(() => {
    y.value = withDelay(delay, withRepeat(withTiming(1, { duration, easing: Easing.inOut(Easing.sin) }), -1, true));
  }, [delay, duration, y]);
  const st = useAnimatedStyle(() => ({ transform: [{ translateY: (y.value - 0.5) * amount * 2 }, { rotate: `${(y.value - 0.5) * 4}deg` }] }));
  return <Animated.View style={[style, st]}>{children}</Animated.View>;
}

/** A small four-point star that fades and grows in a loop. */
export function Twinkle({ x, y, size = 10, delay = 0, color = '#fff6d6' }: { x: number | `${number}%`; y: number | `${number}%`; size?: number; delay?: number; color?: string }) {
  const v = useSharedValue(0);
  useEffect(() => {
    v.value = withDelay(delay, withRepeat(withSequence(withTiming(1, { duration: 700 }), withTiming(0, { duration: 900 }), withTiming(0, { duration: 900 })), -1));
  }, [delay, v]);
  const st = useAnimatedStyle(() => ({ opacity: v.value, transform: [{ scale: 0.4 + v.value * 0.8 }, { rotate: `${v.value * 45}deg` }] }));
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: x, top: y, width: size, height: size }, st]}>
      <Svg width={size} height={size} viewBox="0 0 20 20">
        <Path d="M10 0 L12 8 L20 10 L12 12 L10 20 L8 12 L0 10 L8 8 Z" fill={color} />
      </Svg>
    </Animated.View>
  );
}

/** Very slow zoom in and out for a background photo (Ken Burns). */
export function SlowZoom({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const v = useSharedValue(0);
  useEffect(() => {
    v.value = withRepeat(withTiming(1, { duration: 9000, easing: Easing.inOut(Easing.quad) }), -1, true);
  }, [v]);
  const st = useAnimatedStyle(() => ({ transform: [{ scale: 1 + v.value * 0.12 }, { translateX: -v.value * 8 }] }));
  return <Animated.View style={[style, st]}>{children}</Animated.View>;
}

/** Faint diagonal stripes for a card background. */
export function Stripes({ color = 'rgba(255,255,255,0.06)' }: { color?: string }) {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%">
        {Array.from({ length: 14 }, (_, i) => (
          <Line key={i} x1={i * 26 - 120} y1={0} x2={i * 26} y2={200} stroke={color} strokeWidth={8} />
        ))}
      </Svg>
    </View>
  );
}

// ------------------------------------------------------------------------------------------------ illustrations
const GOLD = ['#ffe08a', '#f4b73c'] as const;

/** Gold trophy with a star, on a podium, with confetti. */
export function TrophyArt({ size = 96 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Defs>
        <SvgGradient id="tg" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={GOLD[0]} />
          <Stop offset="1" stopColor={GOLD[1]} />
        </SvgGradient>
      </Defs>
      <Circle cx="50" cy="44" r="38" fill="rgba(255,255,255,0.1)" />
      <Path d="M30 22 H18 C18 38 26 44 34 44" stroke="url(#tg)" strokeWidth="5" fill="none" strokeLinecap="round" />
      <Path d="M70 22 H82 C82 38 74 44 66 44" stroke="url(#tg)" strokeWidth="5" fill="none" strokeLinecap="round" />
      <Path d="M28 16 H72 V30 C72 46 62 56 50 56 C38 56 28 46 28 30 Z" fill="url(#tg)" />
      <Path d="M34 18 H40 V32 C40 40 44 46 48 48 C40 48 34 40 34 32 Z" fill="rgba(255,255,255,0.45)" />
      <Polygon points="50,24 53,32 61,32 55,37 57,45 50,40 43,45 45,37 39,32 47,32" fill="#fff8e1" />
      <Rect x="45" y="56" width="10" height="10" fill={GOLD[1]} />
      <Rect x="36" y="66" width="28" height="8" rx="2" fill="url(#tg)" />
      <Rect x="28" y="74" width="44" height="12" rx="3" fill="#2a1416" opacity={0.55} />
      <Rect x="40" y="77" width="20" height="5" rx="1.5" fill={GOLD[0]} />
      <Rect x="14" y="14" width="5" height="9" rx="1" fill="#7fdb9b" transform="rotate(-25 16 18)" />
      <Rect x="82" y="56" width="5" height="9" rx="1" fill="#fff" transform="rotate(30 84 60)" />
      <Circle cx="86" cy="18" r="3" fill="#7fdb9b" />
      <Circle cx="12" cy="58" r="2.5" fill={GOLD[0]} />
    </Svg>
  );
}

/** University building with columns, pediment and a flag. */
export function CampusArt({ size = 96 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Circle cx="50" cy="50" r="38" fill="rgba(255,255,255,0.1)" />
      <Line x1="50" y1="8" x2="50" y2="26" stroke="#fff" strokeWidth="2.5" />
      <Path d="M50 9 L66 13 L50 18 Z" fill={GOLD[1]} />
      <Polygon points="14,40 50,22 86,40" fill="#fff" />
      <Polygon points="24,38 50,26 76,38" fill="rgba(76,29,149,0.25)" />
      <Circle cx="50" cy="33" r="3.5" fill={GOLD[1]} />
      <Rect x="16" y="40" width="68" height="6" fill="#ece6ff" />
      {[22, 34, 46, 58, 70].map((x) => (
        <G key={x}>
          <Rect x={x} y="48" width="8" height="28" rx="1.5" fill="#fff" />
          <Rect x={x + 5} y="48" width="3" height="28" fill="rgba(76,29,149,0.18)" />
        </G>
      ))}
      <Rect x="12" y="76" width="76" height="7" rx="2" fill="#fff" />
      <Rect x="8" y="83" width="84" height="6" rx="2" fill="#d9ccff" />
      <Circle cx="88" cy="56" r="2.5" fill={GOLD[0]} />
      <Circle cx="10" cy="26" r="2" fill="#fff" />
    </Svg>
  );
}

/** Phone showing a one-time code, with a tick badge. */
export function PhoneArt({ size = 96 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Circle cx="50" cy="50" r="38" fill="rgba(255,255,255,0.1)" />
      <Rect x="30" y="10" width="40" height="78" rx="9" fill="#0b3d1c" />
      <Rect x="33" y="16" width="34" height="66" rx="6" fill="#f3fff6" />
      <Rect x="44" y="12" width="12" height="2.5" rx="1.2" fill="#2d5c3c" />
      <Rect x="37" y="24" width="26" height="12" rx="4" fill="#16913c" />
      <SvgText x="50" y="33" fontSize="8" fontWeight="bold" fill="#fff" textAnchor="middle">
        OTP
      </SvgText>
      {[38, 45.5, 53, 60.5].map((x, i) => (
        <G key={x}>
          <Rect x={x - 3} y="42" width="6.5" height="9" rx="1.5" fill="#fff" stroke="#16913c" strokeWidth="1" />
          <Circle cx={x + 0.25} cy="46.5" r="1.6" fill={i < 3 ? '#121110' : '#c8bfad'} />
        </G>
      ))}
      <Rect x="37" y="58" width="26" height="8" rx="4" fill="#16913c" opacity={0.25} />
      <Circle cx="72" cy="70" r="12" fill={GOLD[1]} stroke="#fff" strokeWidth="3" />
      <Path d="M66 70 L70.5 74.5 L78 66" stroke="#121110" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <Circle cx="18" cy="30" r="3" fill="#fff" opacity={0.7} />
    </Svg>
  );
}

/** Stack of gold rupee coins with a price tag. */
export function CoinsArt({ size = 96 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Defs>
        <SvgGradient id="cg" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={GOLD[0]} />
          <Stop offset="1" stopColor={GOLD[1]} />
        </SvgGradient>
      </Defs>
      <Circle cx="50" cy="50" r="38" fill="rgba(255,255,255,0.1)" />
      {[78, 70, 62].map((y) => (
        <G key={y}>
          <Rect x="18" y={y} width="40" height="8" rx="4" fill="#c98a12" />
          <Rect x="18" y={y - 2} width="40" height="8" rx="4" fill="url(#cg)" />
        </G>
      ))}
      <Circle cx="64" cy="40" r="22" fill="#c98a12" />
      <Circle cx="62" cy="38" r="22" fill="url(#cg)" />
      <Circle cx="62" cy="38" r="16" fill="none" stroke="#fff3c4" strokeWidth="2" />
      <SvgText x="62" y="46" fontSize="22" fontWeight="bold" fill="#8a5a00" textAnchor="middle">
        ₹
      </SvgText>
      <Path d="M14 22 L34 22 L40 30 L34 38 L14 38 Z" fill="#fff" />
      <Circle cx="34" cy="30" r="2.2" fill="#e08a00" />
      <SvgText x="23" y="33" fontSize="9" fontWeight="bold" fill="#b4400b" textAnchor="middle">
        0
      </SvgText>
    </Svg>
  );
}

const s = StyleSheet.create({
  sweep: { position: 'absolute', top: -60, bottom: -60, left: '40%', width: 70 },
});

// ------------------------------------------------------------------------------------------------ home hero backdrop
const HERO_SPORTS = ['ATHLETICS', 'KABADDI', 'HOCKEY', 'BOXING', 'CRICKET', 'FOOTBALL', 'WRESTLING', 'BADMINTON', 'ARCHERY', 'JUDO', 'SHOOTING', 'VOLLEYBALL'];

function MarqueeRow({ words, reverse, duration, top, size, color }: { words: string[]; reverse?: boolean; duration: number; top: number; size: number; color: string }) {
  const [w, setW] = useState(0);
  const x = useSharedValue(0);
  useEffect(() => {
    if (!w) return;
    x.value = 0;
    x.value = withRepeat(withTiming(1, { duration, easing: Easing.linear }), -1, false);
  }, [w, duration, x]);
  const st = useAnimatedStyle(() => ({ transform: [{ translateX: reverse ? -w + x.value * w : -x.value * w }] }));
  const line = `${words.join('  ·  ')}  ·  `;
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', top, left: 0, flexDirection: 'row' }, st]}>
      {[0, 1].map((i) => (
        <RNText
          key={i}
          onLayout={i === 0 ? (e) => setW(e.nativeEvent.layout.width) : undefined}
          numberOfLines={1}
          style={{ fontFamily: 'ArchivoNarrow_700Bold', fontSize: size, lineHeight: size * 1.05, color, letterSpacing: -1 }}
        >
          {line}
        </RNText>
      ))}
    </Animated.View>
  );
}

/**
 * Home hero backdrop, editorial rather than illustrated: oversized sport names drifting in alternating directions,
 * running-track lane lines and a red floodlight glow, all on ink. The headline sits on top.
 */
export function HeroBackdrop({ photo }: { photo?: string | null }) {
  const a = HERO_SPORTS.slice(0, 6);
  const b = HERO_SPORTS.slice(6);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: '#0d0c0b' }]} />
      {photo ? (
        <SlowZoom style={StyleSheet.absoluteFill}>
          <Image source={photo} style={[StyleSheet.absoluteFill, { opacity: 0.32 }]} contentFit="cover" transition={400} />
        </SlowZoom>
      ) : null}
      <LinearGradient colors={['rgba(13,12,11,0.35)', 'rgba(13,12,11,0)', 'rgba(13,12,11,0.6)']} locations={[0, 0.45, 1]} style={StyleSheet.absoluteFill} />
      <MarqueeRow words={a} duration={38000} top={70} size={96} color="rgba(255,253,248,0.06)" />
      <MarqueeRow words={b} reverse duration={46000} top={170} size={96} color="rgba(255,253,248,0.08)" />
      <MarqueeRow words={[...b].reverse()} duration={42000} top={270} size={96} color="rgba(255,253,248,0.05)" />
      <MarqueeRow words={[...a].reverse()} reverse duration={50000} top={370} size={96} color="rgba(255,253,248,0.06)" />
      <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <Line key={i} x1={`${-20 + i * 22}%`} y1="100%" x2={`${40 + i * 14}%`} y2="35%" stroke="rgba(255,253,248,0.07)" strokeWidth={1.5} />
        ))}
      </Svg>
    </View>
  );
}

// ------------------------------------------------------------------------------------------------ hero motion
function Streak({ top, width, duration, delay, opacity }: { top: number; width: number; duration: number; delay: number; opacity: number }) {
  const x = useSharedValue(0);
  useEffect(() => {
    x.value = withDelay(delay, withRepeat(withTiming(1, { duration, easing: Easing.linear }), -1, false));
  }, [delay, duration, x]);
  const st = useAnimatedStyle(() => ({ transform: [{ translateX: 520 - x.value * (520 + width + 80) }] }));
  return <Animated.View pointerEvents="none" style={[{ position: 'absolute', top, left: 0, width, height: 2, borderRadius: 1, backgroundColor: `rgba(255,253,248,${opacity})` }, st]} />;
}

/**
 * Header motion for Home: speed streaks gliding right to left, a sprinter silhouette bobbing mid-stride, and a trophy
 * and ball drifting slowly. All white at very low opacity; sits behind the header content.
 */
export function HeroMotion({ top = 0 }: { top?: number }) {
  const streaks = [
    { top: top + 70, width: 140, duration: 2600, delay: 0, opacity: 0.18 },
    { top: top + 120, width: 90, duration: 3400, delay: 700, opacity: 0.12 },
    { top: top + 180, width: 180, duration: 2200, delay: 1300, opacity: 0.14 },
    { top: top + 250, width: 110, duration: 3000, delay: 400, opacity: 0.1 },
    { top: top + 330, width: 160, duration: 2800, delay: 1900, opacity: 0.12 },
    { top: top + 420, width: 100, duration: 3600, delay: 900, opacity: 0.1 },
  ];
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {streaks.map((s, i) => (
        <Streak key={i} {...s} />
      ))}
      <Float style={{ position: 'absolute', right: -60, top: top + 30 }} amount={6} duration={900}>
        <MaterialCommunityIcons name="run-fast" size={290} color="rgba(255,253,248,0.08)" />
      </Float>
      <Float style={{ position: 'absolute', right: 24, top: top + 380 }} amount={8} duration={3200} delay={600}>
        <MaterialCommunityIcons name="trophy-outline" size={96} color="rgba(255,253,248,0.07)" />
      </Float>
      <Float style={{ position: 'absolute', left: -20, top: top + 290 }} amount={10} duration={2600} delay={300}>
        <MaterialCommunityIcons name="basketball" size={80} color="rgba(255,253,248,0.06)" />
      </Float>
    </View>
  );
}
