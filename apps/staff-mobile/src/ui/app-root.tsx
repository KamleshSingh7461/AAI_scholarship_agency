import { Archivo_400Regular } from '@expo-google-fonts/archivo/400Regular';
import { Archivo_500Medium } from '@expo-google-fonts/archivo/500Medium';
import { Archivo_600SemiBold } from '@expo-google-fonts/archivo/600SemiBold';
import { Archivo_700Bold } from '@expo-google-fonts/archivo/700Bold';
import { Archivo_800ExtraBold } from '@expo-google-fonts/archivo/800ExtraBold';
import { Archivo_900Black } from '@expo-google-fonts/archivo/900Black';
import { useFonts } from 'expo-font';
import { router, Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, type ReactNode } from 'react';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from '@/auth/auth-context';
import { PhoneLock } from '@/auth/lock';
import { Login } from '@/auth/login';
import { onPushTapped } from '@/lib/push';
import { pushPath } from '@/lib/rules';
import { Wordmark } from '@/ui/brand';
import { EmptyState, ErrorState, Loader } from '@/ui/components';
import { colors, fonts } from '@/ui/theme';
import { ToastProvider } from '@/ui/toast';

void SplashScreen.preventAutoHideAsync().catch(() => undefined);

/** Full-screen messages before the app itself opens. */
const Branded = ({ children }: { children: ReactNode }) => (
  <View style={{ flex: 1, justifyContent: 'center', padding: 24 }}>
    <View style={{ alignItems: 'center' }}>
      <Wordmark height={52} />
    </View>
    <View style={{ minHeight: 220, justifyContent: 'center' }}>{children}</View>
  </View>
);

/** Nothing below this exists until somebody who may use this app is signed in, on a current app, with the phone unlocked. */
function Gate({ children }: { children: ReactNode }) {
  const { status, phone, retry } = useAuth();
  // Did this session come from the phone's storage, or from a code typed just now?
  const typed = useRef(false);
  if (status === 'signed-out') typed.current = true;

  if (status === 'loading') return <Branded><Loader /></Branded>;
  if (status === 'offline')
    return (
      <Branded>
        <ErrorState message="No connection to the server. Check your internet and try again." onRetry={retry} />
      </Branded>
    );
  if (status === 'signed-out') return <Login />;
  if (phone?.updateRequired) {
    return (
      <Branded>
        <EmptyState title="Update the app" body="This version is too old to use safely. Install the latest version, then open the app again." />
      </Branded>
    );
  }
  return (
    <PhoneLock restored={!typed.current}>
      <Screens>{children}</Screens>
    </PhoneLock>
  );
}

function Screens({ children }: { children: ReactNode }) {
  useEffect(() => onPushTapped((p) => router.navigate(pushPath(p))), []);
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.chalk },
        headerTintColor: colors.ink,
        headerTitleStyle: { fontFamily: fonts.bold, fontSize: 17 },
        headerBackButtonDisplayMode: 'minimal',
        contentStyle: { backgroundColor: colors.paper },
      }}
    >
      {children}
    </Stack>
  );
}

/** Fonts, sign-in, phone lock and the stack; `children` are the app's own screens. */
export function AppRoot({ children }: { children: ReactNode }) {
  const [loaded, error] = useFonts({
    Archivo_400Regular,
    Archivo_500Medium,
    Archivo_600SemiBold,
    Archivo_700Bold,
    Archivo_800ExtraBold,
    Archivo_900Black,
  });
  const ready = loaded || !!error; // without the fonts, carry on with the phone's own
  useEffect(() => {
    if (ready) void SplashScreen.hideAsync().catch(() => undefined);
  }, [ready]);
  if (!ready) return null;
  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <View style={{ flex: 1, backgroundColor: colors.paper }}>
        <ToastProvider>
          <AuthProvider>
            <Gate>{children}</Gate>
          </AuthProvider>
        </ToastProvider>
      </View>
    </SafeAreaProvider>
  );
}
