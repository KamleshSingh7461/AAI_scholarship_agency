import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import type { ComponentProps } from 'react';
import { StyleSheet } from 'react-native';
import { headerStyle } from '@/ui/nav';
import { TabHeader } from '@/ui/tab-header';
import { colors, fonts } from '@/ui/theme';
import { haptic } from '@/ui/toast';

type IconName = ComponentProps<typeof Ionicons>['name'];
const icon = (on: IconName, off: IconName) =>
  function TabIcon({ color, focused }: { color: unknown; focused: boolean }) {
    return <Ionicons name={focused ? on : off} color={color as string} size={24} />;
  };

/** Public tabs (no login): home, scholarships, universities. Then the athlete's own dashboard. */
export default function TabsLayout() {
  return (
    <Tabs
      screenListeners={{ tabPress: () => haptic('select') }}
      screenOptions={{
        ...headerStyle,
        tabBarActiveTintColor: colors.brand600,
        tabBarInactiveTintColor: colors.slate500,
        tabBarStyle: { backgroundColor: colors.chalk, borderTopColor: colors.line, borderTopWidth: StyleSheet.hairlineWidth },
        tabBarLabelStyle: { fontFamily: fonts.semibold, fontSize: 11 },
        sceneStyle: { backgroundColor: colors.paper },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Home', headerShown: false, tabBarIcon: icon('home', 'home-outline') }} />
      <Tabs.Screen
        name="scholarships"
        options={{ title: 'Scholarships', header: () => <TabHeader eyebrow="Open now" title="Scholarships" search={false} />, tabBarIcon: icon('trophy', 'trophy-outline') }} />
      <Tabs.Screen
        name="universities"
        options={{
          title: 'Universities',
          header: () => <TabHeader eyebrow="Partners" title="Universities" lead="Partner universities offering sports scholarships through Alumni Connect India." />,
          tabBarIcon: icon('school', 'school-outline') }} />
      <Tabs.Screen
        name="me"
        options={{ title: 'My scholarship', header: () => <TabHeader eyebrow="Your account" title="My scholarship" profile={false} />, tabBarIcon: icon('person-circle', 'person-circle-outline') }} />
    </Tabs>
  );
}
