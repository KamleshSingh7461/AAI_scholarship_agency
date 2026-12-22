import AsyncStorage from '@react-native-async-storage/async-storage';
import { router, Tabs } from 'expo-router';
import { useEffect } from 'react';
import { ONBOARDED_KEY } from '../welcome';
import { Dock, DOCK_HREF } from '@/ui/dock';
import { headerStyle } from '@/ui/nav';
import { TabHeader } from '@/ui/tab-header';
import { colors } from '@/ui/theme';

/** Public tabs (no login): home, scholarships, universities. Then the athlete's own scholarship dashboard. */
export default function TabsLayout() {
  // First launch: show the welcome slides once.
  useEffect(() => {
    AsyncStorage.getItem(ONBOARDED_KEY)
      .then((v) => {
        if (!v) router.push('/welcome');
      })
      .catch(() => undefined);
  }, []);
  return (
    <Tabs
      tabBar={({ state }) => <Dock active={state.routes[state.index]?.name} onPress={(key) => router.navigate(DOCK_HREF[key])} />}
      screenOptions={{
        ...headerStyle,
        sceneStyle: { backgroundColor: colors.paper },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Home', headerShown: false }} />
      <Tabs.Screen name="scholarships" options={{ title: 'Scholarships', header: () => <TabHeader eyebrow="Scholarships and universities" title="Scholarships" search={false} /> }} />
      <Tabs.Screen name="member" options={{ title: 'Member', header: () => <TabHeader eyebrow="Membership · rewards · coupons" title="Member" search={false} /> }} />
      <Tabs.Screen
        name="universities"
        options={{
          title: 'Universities',
          href: null,
          header: () => <TabHeader eyebrow="Partners" title="Universities" lead="Partner universities offering sports scholarships through Alumni Connect India." />,
        }}
      />
      <Tabs.Screen name="me" options={{ title: 'My scholarship', header: () => <TabHeader eyebrow="Applications and awards" title="My scholarship" search={false} /> }} />
    </Tabs>
  );
}
