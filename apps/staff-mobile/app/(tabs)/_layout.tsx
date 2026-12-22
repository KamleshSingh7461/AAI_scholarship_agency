import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { Pressable, View } from 'react-native';
import { can } from '@aci/contracts';
import { useAuth } from '@/auth/auth-context';
import type { ChatCounts } from '@/lib/chats';
import { tabsFor } from '@/lib/rules';
import { useApi } from '@/lib/use-api';
import { usePoll } from '@/lib/use-poll';
import { RemindersProvider, useReminders } from '@/lib/use-reminders';
import { BrandMark } from '@/ui/brand';
import { colors, fonts, tones } from '@/ui/theme';

type Icon = keyof typeof Ionicons.glyphMap;
const icon = (on: Icon, off: Icon) =>
  function TabIcon({ focused }: { focused: boolean }) {
    return <Ionicons name={focused ? on : off} size={23} color={focused ? colors.brand700 : colors.slate600} />;
  };
const AREA = {
  chats: { path: '/chats', title: 'WhatsApp chats', label: 'Chats', icon: icon('chatbubbles', 'chatbubbles-outline') },
  checks: { path: '/checks', title: 'ID checks', label: 'ID checks', icon: icon('id-card', 'id-card-outline') },
  requests: { path: '/requests', title: 'University requests', label: 'Requests', icon: icon('paper-plane', 'paper-plane-outline') },
  athletes: { path: '/athletes', title: 'Find an athlete', label: 'Athletes', icon: icon('people', 'people-outline') },
} as const;

export default function TabsLayout() {
  return (
    <RemindersProvider>
      <Bar />
    </RemindersProvider>
  );
}

const Mark = () => (
  <View style={{ paddingHorizontal: 16 }}>
    <BrandMark />
  </View>
);

const Back = () => (
  <Pressable onPress={() => router.navigate('/more')} hitSlop={12} accessibilityRole="button" accessibilityLabel="Back" style={{ paddingHorizontal: 12 }}>
    <Ionicons name="chevron-back" size={26} color={colors.ink} />
  </Pressable>
);

function Bar() {
  const { user } = useAuth();
  const { due } = useReminders();
  const chats = useApi<ChatCounts>(can(user, 'inbox.use') ? '/notifications/whatsapp/inbox/counts' : null);
  usePoll(chats.reload, 20_000);
  const tabs = tabsFor(user);
  return (
    <Tabs
      backBehavior="history"
      screenOptions={{
        headerStyle: { backgroundColor: colors.chalk },
        headerTitleAlign: 'left',
        headerRight: Mark,
        headerTitleStyle: { fontFamily: fonts.extrabold, fontSize: 21, color: colors.ink },
        sceneStyle: { backgroundColor: colors.paper },
        tabBarActiveTintColor: colors.brand700,
        tabBarInactiveTintColor: colors.slate600,
        tabBarStyle: { backgroundColor: colors.chalk, borderTopColor: colors.line },
        tabBarLabelStyle: { fontFamily: fonts.semibold, fontSize: 11.5 },
        tabBarBadgeStyle: { backgroundColor: tones.red.rule, color: colors.white, fontFamily: fonts.bold, fontSize: 11 },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Home', headerShown: false, tabBarIcon: icon('home', 'home-outline') }} />
      {(Object.keys(AREA) as (keyof typeof AREA)[]).map((k) => (
        <Tabs.Screen
          key={k}
          name={k}
          options={{
            title: AREA[k].title,
            tabBarLabel: AREA[k].label,
            tabBarIcon: AREA[k].icon,
            tabBarBadge: k === 'chats' ? chats.data?.unanswered || undefined : undefined,
            // Not a tab for this person: opened from More, with a way back
            ...(tabs.includes(AREA[k].path) ? {} : { href: null, headerLeft: Back }),
          }}
        />
      ))}
      <Tabs.Screen name="reminders" options={{ title: 'Reminders', tabBarIcon: icon('alarm', 'alarm-outline'), tabBarBadge: due || undefined }} />
      <Tabs.Screen name="more" options={{ title: 'More', tabBarIcon: icon('grid', 'grid-outline') }} />
    </Tabs>
  );
}
