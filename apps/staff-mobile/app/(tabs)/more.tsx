import { router } from 'expo-router';
import { rolesOf } from '@aci/contracts';
import { useAuth } from '@/auth/auth-context';
import { statusLabel } from '@/lib/format';
import { areasFor, tabsFor } from '@/lib/rules';
import { useApi } from '@/lib/use-api';
import { Card, NavRow } from '@/ui/components';
import { Screen } from '@/ui/screen';

/** The person's account, and what their roles give them besides the tabs. */
export default function More() {
  const { user } = useAuth();
  const tabs = tabsFor(user);
  const referrals = useApi<{ has: boolean }>('/marketing/my-referrals/has');
  const rest = areasFor(user).filter((a) => !tabs.includes(a.path));
  return (
    <Screen>
      <Card style={{ padding: 0 }}>
        <NavRow first title={user?.fullName ?? 'My account'} sub={`${rolesOf(user).map(statusLabel).join(', ')} · account, phones, sign out`} icon="person-circle-outline" onPress={() => router.push('/me')} />
      </Card>
      {rest.length ? (
        <Card style={{ padding: 0 }}>
          {rest.map((a, i) => (
            <NavRow key={a.key} first={i === 0} title={a.title} sub={a.sub} icon={a.icon} onPress={() => router.navigate(a.path)} />
          ))}
        </Card>
      ) : null}
      {referrals.data?.has ? (
        <Card style={{ padding: 0 }}>
          <NavRow first title="My referrals" sub="Your code, who joined with it, and your points" icon="gift-outline" onPress={() => router.push('/referrals')} />
        </Card>
      ) : null}
    </Screen>
  );
}
