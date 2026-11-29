import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  FadeInDown,
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { colors, radius } from './theme';
import { haptic } from './toast';

/**
 * Motion kit. Everything respects the phone's "Reduce motion" setting: entrances become plain fades or nothing,
 * counters jump to their value, shimmer stops.
 */

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** Card or tile that dips slightly under the finger and springs back. */
export function PressableScale({ children, style, onPress, scaleTo = 0.97, tap = true, ...rest }: Omit<PressableProps, 'style'> & { style?: StyleProp<ViewStyle>; scaleTo?: number; tap?: boolean; children: ReactNode }) {
  const s = useSharedValue(1);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return (
    <AnimatedPressable
      {...rest}
      onPressIn={(e) => {
        s.value = withSpring(scaleTo, { damping: 18, stiffness: 320 });
        rest.onPressIn?.(e);
      }}
      onPressOut={(e) => {
        s.value = withSpring(1, { damping: 14, stiffness: 260 });
        rest.onPressOut?.(e);
      }}
      onPress={(e) => {
        if (tap) haptic('tap');
        onPress?.(e);
      }}
      style={[style, anim]}
    >
      {children}
    </AnimatedPressable>
  );
}

/** Section that slides up into place, staggered by `index`. */
export function Reveal({ index = 0, children, style }: { index?: number; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <Animated.View entering={FadeInDown.delay(80 + index * 70).duration(480).easing(Easing.out(Easing.cubic))} style={style}>
      {children}
    </Animated.View>
  );
}

/** Counts up from 0 to `value` (like the portal's odometer). `format` turns the running number into text. */
export function useCountUp(value: number | undefined, duration = 1200) {
  const reduce = useReducedMotion();
  const [n, setN] = useState(0);
  const raf = useRef<number | null>(null);
  useEffect(() => {
    if (value === undefined) return;
    if (reduce) {
      setN(value);
      return;
    }
    const start = Date.now();
    const tick = () => {
      const t = Math.min(1, (Date.now() - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setN(value * eased);
      if (t < 1) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => {
      if (raf.current) cancelAnimationFrame(raf.current);
    };
  }, [value, duration, reduce]);
  return value === undefined ? undefined : n;
}

/** Grey placeholder with a light band sweeping across while content loads. */
export function Shimmer({ style, dark }: { style?: StyleProp<ViewStyle>; dark?: boolean }) {
  const reduce = useReducedMotion();
  const x = useSharedValue(0);
  const [w, setW] = useState(0);
  useEffect(() => {
    if (!reduce) x.value = withRepeat(withTiming(1, { duration: 1300, easing: Easing.inOut(Easing.quad) }), -1, false);
  }, [reduce, x]);
  const band = useAnimatedStyle(() => ({ transform: [{ translateX: interpolate(x.value, [0, 1], [-w, w]) }] }));
  const base = dark ? 'rgba(243,239,230,0.08)' : 'rgba(18,17,16,0.07)';
  const shine = dark ? 'rgba(243,239,230,0.14)' : 'rgba(255,253,248,0.7)';
  return (
    <View style={[{ backgroundColor: base, overflow: 'hidden', borderRadius: radius.sm }, style]} onLayout={(e) => setW(e.nativeEvent.layout.width)} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {w > 0 && !reduce ? (
        <Animated.View style={[StyleSheet.absoluteFill, band]}>
          <LinearGradient colors={['transparent', shine, 'transparent']} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={StyleSheet.absoluteFill} />
        </Animated.View>
      ) : null}
    </View>
  );
}

/**
 * Horizontal, snapping carousel with animated page dots. `itemWidth` is the card width; the next card peeks in.
 */
export function Carousel<T>({
  data,
  itemWidth,
  gap = 12,
  inset = 16,
  renderItem,
  keyOf,
  dots = true,
}: {
  data: T[];
  itemWidth: number;
  gap?: number;
  inset?: number;
  renderItem: (item: T, index: number) => ReactNode;
  keyOf: (item: T) => string;
  dots?: boolean;
}) {
  const x = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => {
    x.value = e.contentOffset.x;
  });
  const step = itemWidth + gap;
  return (
    <View>
      <Animated.ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={step}
        decelerationRate="fast"
        disableIntervalMomentum
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={{ paddingHorizontal: inset, gap }}
      >
        {data.map((item, i) => (
          <View key={keyOf(item)} style={{ width: itemWidth, alignSelf: 'stretch' }}>
            {renderItem(item, i)}
          </View>
        ))}
      </Animated.ScrollView>
      {dots && data.length > 1 ? (
        <View style={st.dots}>
          {data.map((item, i) => (
            <Dot key={keyOf(item)} index={i} x={x} step={step} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

function Dot({ index, x, step }: { index: number; x: SharedValue<number>; step: number }) {
  const anim = useAnimatedStyle(() => {
    const d = Math.abs(x.value / step - index);
    const t = Math.max(0, 1 - d);
    return { width: 6 + 14 * t, opacity: 0.3 + 0.7 * t };
  });
  return <Animated.View style={[st.dot, anim]} />;
}

const st = StyleSheet.create({
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: 14 },
  dot: { height: 6, borderRadius: 3, backgroundColor: colors.ink },
});
