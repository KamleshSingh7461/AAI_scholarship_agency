import { router } from 'expo-router';
import { useAuth } from '@/auth/auth-context';
import { roleText } from '@/lib/app-info';
import { areasFor, tabsFor } from '@/lib/rules';
import { Card, NavRow } from '@/ui/components';
import { Screen } from '@/ui/screen';

/** The person's account, and what their duties give them besides the tabs. */
export default function More() {
  const { user } = useAuth();
  const tabs = tabsFor(user);
  const rest = areasFor(user).filter((a) => !tabs.includes(a.path));
  return (
    <Screen>
      <Card style={{ padding: 0 }}>
        <NavRow first title={user?.fullName ?? 'My account'} sub={`${roleText(user).join(', ')} · account, phones, sign out`} icon="person-circle-outline" onPress={() => router.push('/me')} />
      </Card>
      <Card style={{ padding: 0 }}>
        {rest.map((a, i) => (
          <NavRow key={a.path} first={i === 0} title={a.title} sub={a.sub} icon={a.icon} onPress={() => router.navigate(a.path)} />
        ))}
      </Card>
    </Screen>
  );
}
