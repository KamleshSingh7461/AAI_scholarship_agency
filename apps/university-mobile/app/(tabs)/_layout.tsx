import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { Pressable, View } from 'react-native';
import { useAuth } from '@/auth/auth-context';
import { tabsFor } from '@/lib/rules';
import { useWaiting } from '@/lib/use-waiting';
import { BrandMark } from '@/ui/brand';
import { colors, fonts, tones } from '@/ui/theme';

type Icon = keyof typeof Ionicons.glyphMap;
const icon = (on: Icon, off: Icon) =>
  function TabIcon({ focused }: { focused: boolean }) {
    return <Ionicons name={focused ? on : off} size={23} color={focused ? colors.brand700 : colors.slate600} />;
  };
const AREA = {
  applications: { path: '/applications', title: 'Applications', label: 'Applications', icon: icon('document-text', 'document-text-outline') },
  requests: { path: '/requests', title: 'Athlete requests', label: 'Requests', icon: icon('paper-plane', 'paper-plane-outline') },
  students: { path: '/students', title: 'Students', label: 'Students', icon: icon('people', 'people-outline') },
  scholarships: { path: '/scholarships', title: 'Scholarships', label: 'Scholarships', icon: icon('ribbon', 'ribbon-outline') },
} as const;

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

export default function TabsLayout() {
  const { user } = useAuth();
  const waiting = useWaiting();
  const tabs = tabsFor(user);
  const badge: Partial<Record<keyof typeof AREA, number>> = { applications: waiting.applications, requests: waiting.requests };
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
            tabBarBadge: badge[k] || undefined,
            // Not a tab for this person: opened from More, with a way back
            ...(tabs.includes(AREA[k].path) ? {} : { href: null, headerLeft: Back }),
          }}
        />
      ))}
      <Tabs.Screen name="more" options={{ title: 'More', tabBarIcon: icon('grid', 'grid-outline') }} />
    </Tabs>
  );
}
