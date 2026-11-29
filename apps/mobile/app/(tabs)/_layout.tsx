import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@/ui/theme';

/** Two tabs: the public scholarship catalogue (no login) and the athlete's own dashboard. */
export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.brand600,
        tabBarInactiveTintColor: colors.slate500,
        headerTitleStyle: { fontWeight: '700' },
        sceneStyle: { backgroundColor: colors.paper },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{ title: 'Scholarships', tabBarIcon: ({ color, size }) => <Ionicons name="trophy-outline" color={color as string} size={size} /> }}
      />
      <Tabs.Screen
        name="me"
        options={{ title: 'My scholarship', tabBarIcon: ({ color, size }) => <Ionicons name="person-circle-outline" color={color as string} size={size} /> }}
      />
    </Tabs>
  );
}
