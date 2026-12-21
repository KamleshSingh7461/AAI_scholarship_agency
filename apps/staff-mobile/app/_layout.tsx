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
import { router, Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef } from 'react';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from '@/auth/auth-context';
import { PhoneLock } from '@/auth/lock';
import { Login } from '@/auth/login';
import { onPushTapped } from '@/lib/push';
import { pushPath } from '@/lib/rules';
import { EmptyState, ErrorState, Loader } from '@/ui/components';
import { colors, fonts } from '@/ui/theme';
import { ToastProvider } from '@/ui/toast';

void SplashScreen.preventAutoHideAsync().catch(() => undefined);

/** Nothing below this exists until a staff member is signed in, on a current app, with the phone unlocked. */
function Gate() {
  const { status, phone, retry } = useAuth();
  // Did this session come from the phone's storage, or from a code typed just now?
  const typed = useRef(false);
  if (status === 'signed-out') typed.current = true;

  if (status === 'loading') return <Loader />;
  if (status === 'offline') return <ErrorState message="No connection to the server. Check your internet and try again." onRetry={retry} />;
  if (status === 'signed-out') return <Login />;
  if (phone?.updateRequired) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', padding: 24 }}>
        <EmptyState title="Update the app" body="This version is too old to use safely. Install the latest version, then open the app again." />
      </View>
    );
  }
  return (
    <PhoneLock restored={!typed.current}>
      <Screens />
    </PhoneLock>
  );
}

function Screens() {
  useEffect(() => onPushTapped((p) => router.navigate(pushPath(p))), []);
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.paper },
        headerShadowVisible: false,
        headerTintColor: colors.ink,
        headerTitleStyle: { fontFamily: fonts.bold, fontSize: 17 },
        headerBackButtonDisplayMode: 'minimal',
        contentStyle: { backgroundColor: colors.paper },
      }}
    >
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="me" options={{ title: 'My account' }} />
      <Stack.Screen name="phones" options={{ title: 'Staff phones' }} />
      <Stack.Screen name="chats/index" options={{ title: 'WhatsApp chats' }} />
      <Stack.Screen name="chats/[id]/index" options={{ title: 'Chat' }} />
      <Stack.Screen name="chats/[id]/details" options={{ title: 'Chat details' }} />
      <Stack.Screen name="chats/[id]/template" options={{ title: 'Send a template' }} />
      <Stack.Screen name="checks/index" options={{ title: 'ID checks' }} />
      <Stack.Screen name="checks/[id]/index" options={{ title: 'Profile' }} />
      <Stack.Screen name="checks/[id]/document" options={{ title: 'Document' }} />
      <Stack.Screen name="catalogue/index" options={{ title: 'Universities and scholarships' }} />
      <Stack.Screen name="catalogue/university/[id]" options={{ title: 'University' }} />
      <Stack.Screen name="catalogue/university/edit" options={{ title: 'University' }} />
      <Stack.Screen name="catalogue/scholarship/[id]" options={{ title: 'Scholarship' }} />
      <Stack.Screen name="catalogue/scholarship/edit" options={{ title: 'Scholarship' }} />
      <Stack.Screen name="approvals" options={{ title: 'Approvals' }} />
      <Stack.Screen name="picture" options={{ title: 'Picture' }} />
      <Stack.Screen name="staff" options={{ title: 'Block a person' }} />
    </Stack>
  );
}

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
            <Gate />
          </AuthProvider>
        </ToastProvider>
      </View>
    </SafeAreaProvider>
  );
}
