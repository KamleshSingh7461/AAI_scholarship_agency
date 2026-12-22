import * as Haptics from 'expo-haptics';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from './text';
import { colors, space } from './theme';

type Tone = 'success' | 'error' | 'info';
interface ToastState {
  id: number;
  tone: Tone;
  message: string;
}

const Ctx = createContext<((message: string, tone?: Tone) => void) | null>(null);

/** Short confirmation at the bottom of the screen (ink panel with a coloured rule, like the web toasts). */
export function ToastProvider({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const [toast, setToast] = useState<ToastState | null>(null);
  const y = useRef(new Animated.Value(0)).current;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const show = useCallback(
    (message: string, tone: Tone = 'success') => {
      if (timer.current) clearTimeout(timer.current);
      setToast({ id: Date.now(), tone, message });
      haptic(tone === 'error' ? 'error' : 'success');
      timer.current = setTimeout(() => {
        Animated.timing(y, { toValue: 0, duration: 200, useNativeDriver: Platform.OS !== 'web' }).start(() => setToast(null));
      }, 2800);
    },
    [y],
  );

  useEffect(() => {
    if (toast) Animated.spring(y, { toValue: 1, useNativeDriver: Platform.OS !== 'web', bounciness: 4 }).start();
  }, [toast, y]);

  return (
    <Ctx.Provider value={show}>
      {children}
      {toast ? (
        <View pointerEvents="none" style={[st.host, { bottom: insets.bottom + 72 }]}>
          <Animated.View
            accessibilityLiveRegion="polite"
            style={[
              st.toast,
              { borderLeftColor: toast.tone === 'error' ? colors.brand500 : toast.tone === 'success' ? colors.accent500 : colors.paper },
              { opacity: y, transform: [{ translateY: y.interpolate({ inputRange: [0, 1], outputRange: [20, 0] }) }] },
            ]}
          >
            <Text style={st.text}>{toast.message}</Text>
          </Animated.View>
        </View>
      ) : null}
    </Ctx.Provider>
  );
}

export function useToast() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useToast must be used inside <ToastProvider>');
  return v;
}

/** Light haptic feedback; silently does nothing where unsupported (web, some Android devices). */
export function haptic(kind: 'tap' | 'select' | 'success' | 'error' | 'warning' = 'tap') {
  if (Platform.OS === 'web') return;
  const p =
    kind === 'tap'
      ? Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
      : kind === 'select'
        ? Haptics.selectionAsync()
        : Haptics.notificationAsync(
            kind === 'success' ? Haptics.NotificationFeedbackType.Success : kind === 'error' ? Haptics.NotificationFeedbackType.Error : Haptics.NotificationFeedbackType.Warning,
          );
  void p.catch(() => undefined);
}

const st = StyleSheet.create({
  host: { position: 'absolute', left: space.lg, right: space.lg, alignItems: 'center' },
  toast: { backgroundColor: colors.ink, borderRadius: 4, borderLeftWidth: 4, paddingVertical: 12, paddingHorizontal: 16, maxWidth: 480, alignSelf: 'stretch' },
  text: { color: colors.paper, fontSize: 14, fontWeight: '600', lineHeight: 20 },
});
