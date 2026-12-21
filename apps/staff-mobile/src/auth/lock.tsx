import { Ionicons } from '@expo/vector-icons';
import * as LocalAuthentication from 'expo-local-authentication';
import * as ScreenCapture from 'expo-screen-capture';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, Platform, StyleSheet, View } from 'react-native';
import { useAuth } from '@/auth/auth-context';
import { APP } from '@/lib/app-info';
import { shouldLock } from '@/lib/rules';
import { Wordmark } from '@/ui/brand';
import { Button } from '@/ui/components';
import { Display, Text } from '@/ui/text';
import { colors, space } from '@/ui/theme';

const web = Platform.OS === 'web';

/**
 * Fingerprint, face or phone PIN before anything is shown: when the app starts, and after 2 minutes away. While locked
 * the screens do not exist at all, so nothing can be read behind the lock.
 */
export function PhoneLock({ restored, children }: { restored: boolean; children: ReactNode }) {
  const { signOut } = useAuth();
  // Somebody who just typed a sign-in code has shown who they are.
  const [locked, setLocked] = useState(restored);
  const [noScreenLock, setNoScreenLock] = useState(false);
  const leftAt = useRef<number | null>(null);
  const asking = useRef(false);

  useEffect(() => {
    if (web) return;
    // Android: no screenshots, and an empty card in the list of open apps. iPhone: the preview is blurred.
    void ScreenCapture.preventScreenCaptureAsync('staff').catch(() => undefined);
    if (Platform.OS === 'ios') void ScreenCapture.enableAppSwitcherProtectionAsync(1).catch(() => undefined);
    return () => {
      void ScreenCapture.allowScreenCaptureAsync('staff').catch(() => undefined);
    };
  }, []);

  useEffect(() => {
    const s = AppState.addEventListener('change', (now) => {
      if (now === 'background') leftAt.current ??= Date.now();
      if (now !== 'active') return;
      if (leftAt.current !== null && shouldLock(leftAt.current, Date.now())) setLocked(true);
      leftAt.current = null;
    });
    return () => s.remove();
  }, []);

  const unlock = useCallback(async () => {
    if (web) return setLocked(false);
    if (asking.current) return;
    asking.current = true;
    try {
      const none = (await LocalAuthentication.getEnrolledLevelAsync()) === LocalAuthentication.SecurityLevel.NONE;
      setNoScreenLock(none);
      if (none) return;
      const r = await LocalAuthentication.authenticateAsync({ promptMessage: APP.openPrompt, cancelLabel: 'Cancel' });
      if (r.success) setLocked(false);
    } catch {
      // stays locked; the button tries again
    } finally {
      asking.current = false;
    }
  }, []);

  // A phone without a screen lock may not be used at all, also right after signing in.
  useEffect(() => {
    if (web) return;
    void LocalAuthentication.getEnrolledLevelAsync()
      .then((l) => l === LocalAuthentication.SecurityLevel.NONE && (setNoScreenLock(true), setLocked(true)))
      .catch(() => setLocked(true));
  }, []);

  useEffect(() => {
    if (locked && !web) void unlock();
  }, [locked, unlock]);

  if (!locked) return children;
  return (
    <View style={st.wrap}>
      <View style={{ marginBottom: space.xl }}>
        <Wordmark height={56} onInk />
      </View>
      <Ionicons name="lock-closed" size={32} color={colors.onInk} />
      <Display size={28} color={colors.paper}>
        {noScreenLock ? 'Set a screen lock' : 'Locked'}
      </Display>
      <Text style={st.text}>
        {noScreenLock ? "This app needs a phone with a PIN, fingerprint or face lock. Turn one on in the phone's settings, then try again." : 'Use your fingerprint, face or phone PIN.'}
      </Text>
      <Button title={noScreenLock ? 'Try again' : 'Unlock'} onPress={() => void unlock()} style={{ alignSelf: 'stretch' }} />
      <Text onPress={() => void signOut()} style={st.out} accessibilityRole="button">
        Sign out
      </Text>
    </View>
  );
}

const st = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center', padding: space.xl, gap: space.lg },
  text: { color: colors.onInkMuted, fontSize: 15, lineHeight: 22, textAlign: 'center', maxWidth: 320 },
  out: { color: colors.onInkMuted, fontSize: 15, fontWeight: '600', padding: space.md },
});
