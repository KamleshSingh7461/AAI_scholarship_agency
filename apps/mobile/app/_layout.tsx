import { Archivo_400Regular } from '@expo-google-fonts/archivo/400Regular';
import { Archivo_500Medium } from '@expo-google-fonts/archivo/500Medium';
import { Archivo_600SemiBold } from '@expo-google-fonts/archivo/600SemiBold';
import { Archivo_700Bold } from '@expo-google-fonts/archivo/700Bold';
import { Archivo_800ExtraBold } from '@expo-google-fonts/archivo/800ExtraBold';
import { Archivo_900Black } from '@expo-google-fonts/archivo/900Black';
import { ArchivoNarrow_700Bold } from '@expo-google-fonts/archivo-narrow/700Bold';
import { IBMPlexMono_500Medium } from '@expo-google-fonts/ibm-plex-mono/500Medium';
import { IBMPlexMono_600SemiBold } from '@expo-google-fonts/ibm-plex-mono/600SemiBold';
import { useFonts } from 'expo-font';
import { Stack, router } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Platform, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider } from '@/auth/auth-context';
import { AthleteProvider } from '@/lib/athlete-context';
import { ShortlistProvider } from '@/lib/shortlist';
import { NamePromptHost } from '@/payments/name-prompt';
import { headerStyle } from '@/ui/nav';
import { BottomNav } from '@/ui/bottom-nav';
import { RoundIcon } from '@/ui/tab-header';
import { Display } from '@/ui/text';
import { colors } from '@/ui/theme';
import { ToastProvider } from '@/ui/toast';

void SplashScreen.preventAutoHideAsync().catch(() => undefined);

export default function RootLayout() {
  const [loaded, error] = useFonts({
    Archivo_400Regular,
    Archivo_500Medium,
    Archivo_600SemiBold,
    Archivo_700Bold,
    Archivo_800ExtraBold,
    Archivo_900Black,
    ArchivoNarrow_700Bold,
    IBMPlexMono_500Medium,
    IBMPlexMono_600SemiBold,
  });
  const ready = loaded || !!error; // if fonts fail to load, carry on with the system font rather than a blank screen

  useEffect(() => {
    if (ready) void SplashScreen.hideAsync().catch(() => undefined);
  }, [ready]);
  if (!ready) return null;

  return (
    <SafeAreaProvider>
      <AuthProvider>
        <AthleteProvider>
          <ToastProvider>
            <ShortlistProvider>
              <StatusBar style="dark" />
              <NamePromptHost />
              <View style={{ flex: 1, backgroundColor: colors.paper }}>
                <Stack
                  screenOptions={{
                    ...headerStyle,
                    headerBackButtonDisplayMode: 'minimal',
                    // Page titles centred, in the condensed uppercase display face, between the back button and the page actions.
                    headerTitleAlign: 'center',
                    headerTitle: ({ children }) => (
                      <Display size={22} numberOfLines={1} style={{ maxWidth: 220, textAlign: 'center' }}>
                        {children}
                      </Display>
                    ),
                    // Round back button (same look as the tab header buttons) on every pushed screen.
                    headerLeft: ({ canGoBack }) =>
                      canGoBack ? (
                        <View style={{ marginLeft: Platform.OS === 'web' ? 12 : 0 }}>
                          <RoundIcon name="chevron-back" label="Back" onPress={() => router.back()} />
                        </View>
                      ) : null,
                    contentStyle: { backgroundColor: colors.paper },
                    // Swipe right from anywhere on the screen (not just the edge) to go back, on every pushed screen.
                    gestureEnabled: true,
                    fullScreenGestureEnabled: true,
                    animation: 'slide_from_right',
                  }}
                >
                  <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
                  <Stack.Screen name="login" options={{ title: '', presentation: 'modal' }} />
                  <Stack.Screen name="welcome" options={{ headerShown: false, animation: 'fade', gestureEnabled: false }} />
                  <Stack.Screen name="programme/[id]" options={{ title: 'Scholarship' }} />
                  <Stack.Screen name="apply-university/[slug]" options={{ title: 'Apply' }} />
                  <Stack.Screen name="profile/index" options={{ title: 'Athlete profile' }} />
                </Stack>
                <BottomNav />
              </View>
            </ShortlistProvider>
          </ToastProvider>
        </AthleteProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
