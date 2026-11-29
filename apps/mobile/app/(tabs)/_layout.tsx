import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@/ui/theme';

/** Public tabs (no login): home, scholarships, universities. Then the athlete's own dashboard. */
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
        options={{ title: 'Home', headerTitle: 'Alumni Connect India', tabBarIcon: ({ color, size }) => <Ionicons name="home-outline" color={color as string} size={size} /> }}
      />
      <Tabs.Screen
        name="scholarships"
        options={{ title: 'Scholarships', tabBarIcon: ({ color, size }) => <Ionicons name="trophy-outline" color={color as string} size={size} /> }}
      />
      <Tabs.Screen
        name="universities"
        options={{ title: 'Universities', tabBarIcon: ({ color, size }) => <Ionicons name="school-outline" color={color as string} size={size} /> }}
      />
      <Tabs.Screen
        name="me"
        options={{ title: 'My scholarship', tabBarIcon: ({ color, size }) => <Ionicons name="person-circle-outline" color={color as string} size={size} /> }}
      />
    </Tabs>
  );
}
