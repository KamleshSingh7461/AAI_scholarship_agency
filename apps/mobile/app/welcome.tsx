import AsyncStorage from '@react-native-async-storage/async-storage';
import { Image } from 'expo-image';
import { Stack, useRouter } from 'expo-router';
import { useEffect } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@/auth/auth-context';
import { AthleteCardHero, CampusBackdrop, HERO_RED, SgfiBand } from '@/home/web-sections';
import { Text } from '@/ui/text';
import { colors, fonts, space } from '@/ui/theme';
import { haptic } from '@/ui/toast';

export const ONBOARDED_KEY = 'aci.onboarded.v1';
const LOGO = require('../assets/app-icon.png');

/**
 * First launch: sign-up first, like the website's homepage. The SGFI band, then "build your athlete card" (sport, level,
 * age, mobile number → the code is sent at once), the 30-second quiz for those not ready, or explore first.
 * Shown once; remembered on the device.
 */
export default function Welcome() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { status } = useAuth();

  useEffect(() => {
    // Seen once is enough: whatever the athlete taps next (sign up, quiz, explore), do not show it again.
    AsyncStorage.setItem(ONBOARDED_KEY, '1').catch(() => undefined);
  }, []);

  const explore = () => {
    haptic('select');
    router.replace('/');
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: HERO_RED }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen options={{ headerShown: false, gestureEnabled: false }} />
      <CampusBackdrop height={insets.top + 600} />
      <ScrollView contentContainerStyle={[st.wrap, { paddingTop: insets.top + space.md, paddingBottom: insets.bottom + space.xl }]} keyboardShouldPersistTaps="handled">
        <View style={st.top}>
          <Animated.View entering={FadeIn.duration(500)} style={st.brand}>
            <Image source={LOGO} style={st.logo} contentFit="contain" />
            <Text style={st.brandText}>Alumni Connect India</Text>
          </Animated.View>
          <Pressable onPress={explore} hitSlop={10} accessibilityRole="button" accessibilityLabel="Skip">
            <Text style={st.skip}>Skip</Text>
          </Pressable>
        </View>
        <Animated.View entering={FadeInDown.delay(80).duration(450)}>
          <SgfiBand />
        </Animated.View>
        <Animated.View entering={FadeInDown.delay(160).duration(500)}>
          <AthleteCardHero authed={status === 'authenticated'} onExplore={explore} flat />
        </Animated.View>
        <Text style={st.login}>
          Already registered?{' '}
          <Text style={st.loginLink} onPress={() => router.push('/login')} accessibilityRole="link">
            Log in
          </Text>
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const st = StyleSheet.create({
  wrap: { paddingHorizontal: space.md, gap: space.md },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 4 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  logo: { width: 32, height: 32, borderRadius: 8 },
  brandText: { fontSize: 15, fontFamily: fonts.extrabold, color: colors.chalk },
  skip: { fontSize: 15, fontFamily: fonts.bold, color: 'rgba(255,253,248,0.85)' },
  login: { textAlign: 'center', fontSize: 14, color: 'rgba(255,253,248,0.85)' },
  loginLink: { fontFamily: fonts.bold, color: colors.chalk, textDecorationLine: 'underline' },
});
