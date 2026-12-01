import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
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

// ------------------------------------------------------------------------------------------------ home hero scene
/**
 * Home hero background: night stadium with floodlight beams, a university skyline on the horizon, a running track,
 * athletes in motion (sprinter, jumper, footballer), a floating graduation cap and a gold medal. Scales to fill.
 */
export function HeroScene() {
  const athlete = (x: number, y: number, s: number, pose: 'run' | 'jump' | 'kick', fill: string) => {
    const limbs =
      pose === 'run'
        ? 'M0 0 L-6 22 M0 0 L10 18 M-2 -20 L-16 -6 M-2 -20 L14 -14 M0 0 L2 -22 M-6 22 L-18 30 M10 18 L22 14'
        : pose === 'jump'
          ? 'M0 0 L-12 14 M0 0 L12 14 M0 -22 L-14 -40 M0 -22 L14 -40 M0 0 L0 -22 M-12 14 L-8 28 M12 14 L8 28'
          : 'M0 0 L-8 24 M0 0 L18 8 M0 -22 L-14 -10 M0 -22 L12 -30 M0 0 L0 -22 M18 8 L30 2';
    return (
      <G transform={`translate(${x} ${y}) scale(${s})`}>
        <Path d={limbs} stroke={fill} strokeWidth={7} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        <Circle cx={pose === 'run' ? 4 : 0} cy={-32} r={7.5} fill={fill} />
      </G>
    );
  };
  return (
    <Svg width="100%" height="100%" viewBox="0 0 400 460" preserveAspectRatio="xMidYMid slice">
      <Defs>
        <SvgGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#0d0c0b" />
          <Stop offset="0.55" stopColor="#3a1014" />
          <Stop offset="1" stopColor="#8f1a20" />
        </SvgGradient>
        <SvgGradient id="beam" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#fff6d6" stopOpacity="0.35" />
          <Stop offset="1" stopColor="#fff6d6" stopOpacity="0" />
        </SvgGradient>
        <SvgGradient id="track" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#b8262d" />
          <Stop offset="1" stopColor="#6e1217" />
        </SvgGradient>
        <SvgGradient id="gold" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#ffe08a" />
          <Stop offset="1" stopColor="#f4b73c" />
        </SvgGradient>
      </Defs>
      <Rect width="400" height="460" fill="url(#sky)" />
      {/* floodlights and their beams */}
      <Polygon points="40,40 0,330 140,330" fill="url(#beam)" />
      <Polygon points="360,40 260,330 400,330" fill="url(#beam)" />
      {[40, 360].map((x) => (
        <G key={x}>
          <Rect x={x - 2} y={40} width={4} height={260} fill="#2a1416" />
          <Rect x={x - 16} y={28} width={32} height={14} rx={3} fill="#fff3c4" />
        </G>
      ))}
      {/* stars */}
      {[
        [90, 60],
        [150, 30],
        [230, 70],
        [300, 40],
        [200, 20],
      ].map(([x, y]) => (
        <Circle key={`${x}-${y}`} cx={x} cy={y} r={1.6} fill="#fff6d6" opacity={0.8} />
      ))}
      {/* university skyline */}
      <G opacity={0.9}>
        <Rect x={70} y={230} width={260} height={70} fill="#1a0d0e" />
        <Polygon points="150,230 200,196 250,230" fill="#1a0d0e" />
        <Rect x={185} y={160} width={30} height={40} fill="#1a0d0e" />
        <Polygon points="180,160 200,140 220,160" fill="#1a0d0e" />
        <Circle cx={200} cy={178} r={7} fill="#f4c65a" opacity={0.85} />
        {[160, 176, 192, 208, 224, 240].map((x) => (
          <Rect key={x} x={x - 3} y={236} width={6} height={50} fill="#2c1517" />
        ))}
        {[84, 100, 116, 284, 300, 316].map((x) => (
          <Rect key={x} x={x} y={248} width={8} height={10} fill="#f4c65a" opacity={0.55} />
        ))}
        <Rect x={40} y={250} width={34} height={50} fill="#150a0b" />
        <Rect x={326} y={244} width={40} height={56} fill="#150a0b" />
      </G>
      {/* running track */}
      <Path d="M-20 330 Q200 290 420 330 L420 460 L-20 460 Z" fill="url(#track)" />
      {[0, 1, 2, 3].map((i) => (
        <Path key={i} d={`M-20 ${350 + i * 26} Q200 ${312 + i * 30} 420 ${350 + i * 26}`} stroke="rgba(255,253,248,0.55)" strokeWidth={2} fill="none" />
      ))}
      {/* athletes */}
      {athlete(110, 372, 1.25, 'run', '#fffdf8')}
      {athlete(205, 352, 1.05, 'jump', '#f4c65a')}
      {athlete(300, 380, 1.2, 'kick', '#fffdf8')}
      <Circle cx={340} cy={384} r={7} fill="#fffdf8" />
      {/* graduation cap */}
      <G transform="translate(300 120) rotate(-12)">
        <Polygon points="0,0 42,-16 84,0 42,16" fill="#121110" stroke="#f4c65a" strokeWidth={2} />
        <Path d="M18 7 L18 22 Q42 34 66 22 L66 7" fill="#121110" stroke="#f4c65a" strokeWidth={2} />
        <Line x1={42} y1={0} x2={78} y2={10} stroke="#f4c65a" strokeWidth={2} />
        <Circle cx={78} cy={22} r={4} fill="#f4c65a" />
        <Line x1={78} y1={10} x2={78} y2={20} stroke="#f4c65a" strokeWidth={2} />
      </G>
      {/* gold medal */}
      <G transform="translate(70 120)">
        <Polygon points="-10,-30 0,-8 10,-30" fill="#d0262e" />
        <Polygon points="4,-30 14,-8 24,-30" fill="#16913c" />
        <Circle cx={7} cy={4} r={17} fill="url(#gold)" stroke="#fff3c4" strokeWidth={2} />
        <Polygon points="7,-6 10,1 17,1 11,6 13,13 7,9 1,13 3,6 -3,1 4,1" fill="#fff8e1" />
      </G>
    </Svg>
  );
}
