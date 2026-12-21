import { Stack } from 'expo-router';
import { AppRoot } from '@/ui/app-root';

export default function RootLayout() {
  return (
    <AppRoot>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="me" options={{ title: 'My account' }} />
      <Stack.Screen name="phones" options={{ title: 'Staff phones' }} />
      <Stack.Screen name="chats/[id]/index" options={{ title: 'Chat' }} />
      <Stack.Screen name="chats/[id]/details" options={{ title: 'Chat details' }} />
      <Stack.Screen name="chats/[id]/template" options={{ title: 'Send a template' }} />
      <Stack.Screen name="athletes/[id]" options={{ title: 'Athlete' }} />
      <Stack.Screen name="requests/[id]" options={{ title: 'University request' }} />
      <Stack.Screen name="reminders/edit" options={{ title: 'Reminder' }} />
      <Stack.Screen name="checks/[id]/index" options={{ title: 'Profile' }} />
      <Stack.Screen name="checks/[id]/document" options={{ title: 'Document' }} />
      <Stack.Screen name="catalogue/index" options={{ title: 'Universities and scholarships' }} />
      <Stack.Screen name="catalogue/university/[id]" options={{ title: 'University' }} />
      <Stack.Screen name="catalogue/university/edit" options={{ title: 'University' }} />
      <Stack.Screen name="catalogue/scholarship/[id]" options={{ title: 'Scholarship' }} />
      <Stack.Screen name="catalogue/scholarship/edit" options={{ title: 'Scholarship' }} />
      <Stack.Screen name="approvals" options={{ title: 'Approvals' }} />
      <Stack.Screen name="file" options={{ title: 'Document' }} />
      <Stack.Screen name="referrals" options={{ title: 'My referrals' }} />
      <Stack.Screen name="applications/index" options={{ title: 'Applications' }} />
      <Stack.Screen name="applications/[id]" options={{ title: 'Application' }} />
      <Stack.Screen name="students/index" options={{ title: 'Students' }} />
      <Stack.Screen name="students/[id]" options={{ title: 'Student' }} />
      <Stack.Screen name="paperwork" options={{ title: 'Paperwork' }} />
      <Stack.Screen name="renewals" options={{ title: 'Yearly renewals' }} />
      <Stack.Screen name="picture" options={{ title: 'Picture' }} />
      <Stack.Screen name="staff" options={{ title: 'Block a person' }} />
    </AppRoot>
  );
}
