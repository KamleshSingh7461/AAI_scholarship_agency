import { Stack } from 'expo-router';
import { AppRoot } from '@/ui/app-root';

export default function RootLayout() {
  return (
    <AppRoot>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="me" options={{ title: 'My account' }} />
      <Stack.Screen name="file" options={{ title: 'Document' }} />
      <Stack.Screen name="applications/[id]" options={{ title: 'Application' }} />
      <Stack.Screen name="athletes/[id]" options={{ title: 'Athlete' }} />
      <Stack.Screen name="students/[id]" options={{ title: 'Student' }} />
      <Stack.Screen name="renewals" options={{ title: 'Yearly renewals' }} />
      <Stack.Screen name="paperwork" options={{ title: 'Signed papers' }} />
      <Stack.Screen name="catalogue/scholarship/[id]" options={{ title: 'Scholarship' }} />
      <Stack.Screen name="catalogue/scholarship/edit" options={{ title: 'Scholarship' }} />
      <Stack.Screen name="catalogue/university/edit" options={{ title: 'Edit your page' }} />
      <Stack.Screen name="page" options={{ title: 'Public page' }} />
      <Stack.Screen name="seats" options={{ title: 'Seats and agreements' }} />
      <Stack.Screen name="team/index" options={{ title: 'Team' }} />
      <Stack.Screen name="team/edit" options={{ title: 'Colleague' }} />
    </AppRoot>
  );
}
