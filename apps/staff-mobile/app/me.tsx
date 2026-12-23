import { useEffect, useState } from 'react';
import { Linking, View } from 'react-native';
import { useAuth } from '@/auth/auth-context';
import { api } from '@/lib/api';
import { APP, roleText } from '@/lib/app-info';
import { APP_VERSION } from '@/lib/config';
import { confirm } from '@/lib/confirm';
import { phoneLine } from '@/lib/format';
import { pushState, type PushState } from '@/lib/push';
import type { Phone } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { Wordmark } from '@/ui/brand';
import { Badge, Button, Card, ErrorState, Loader, NavRow, Row } from '@/ui/components';
import { Screen } from '@/ui/screen';
import { Eyebrow, Text } from '@/ui/text';
import { colors, space } from '@/ui/theme';
import { useToast } from '@/ui/toast';

const PUSH: Record<PushState, string> = { on: 'On', off: 'Off', blocked: 'Off in phone settings', unavailable: 'Not set up in this version' };

/** The person, their phones, and signing out. */
export default function Me() {
  const { user, phone, signOut } = useAuth();
  const toast = useToast();
  const phones = useApi<Phone[]>('/auth/me/phones');
  const [push, setPush] = useState<PushState>('unavailable');
  useEffect(() => void pushState().then(setPush).catch(() => undefined), []);

  const signOutPhone = async (p: Phone) => {
    if (!(await confirm(`Sign out ${p.name}?`, APP.signOutPhoneText, 'Sign out'))) return;
    try {
      await api(`/auth/me/phones/${p.id}/sign-out`, { method: 'POST' });
      toast('Phone signed out');
      await phones.reload();
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  };
  const test = async () => {
    try {
      await api('/auth/me/phone/test-push', { method: 'POST' });
      toast('Sent. It should arrive in a few seconds.');
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  };

  return (
    <Screen refreshing={phones.refreshing} onRefresh={phones.refresh}>
      <Card>
        <Row label="Name" value={user?.fullName ?? '—'} />
        <Row label="Mobile" value={user?.phone ?? '—'} />
        <Row label={APP.rolesLabel} value={roleText(user).join(', ')} />
        {phone?.mayCheckIds ? <Row label="ID checks on this phone" value={{ NONE: 'Off', ASKED: 'Waiting for approval', APPROVED: 'Approved' }[phone.phone.idChecks]} /> : null}
        <Row label="Notifications" value={PUSH[push]} last />
        {push === 'on' ? <Button title="Send me a test" variant="ghost" onPress={() => void test()} /> : null}
      </Card>

      <Card title="My phones">
        {phones.error && !phones.data ? <ErrorState message={phones.error.message} onRetry={phones.reload} /> : !phones.data ? <Loader /> : null}
        {phones.data?.map((p) => (
          <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.sm }}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 15.5, fontWeight: '700' }}>{p.name}</Text>
              <Text style={{ fontSize: 13, color: colors.slate500, marginTop: 2 }}>{phoneLine(p)}</Text>
            </View>
            {p.current ? <Badge label="This phone" tone="green" /> : <Button title="Sign out" variant="ghost" onPress={() => void signOutPhone(p)} />}
          </View>
        ))}
      </Card>

      <Card style={{ padding: 0 }}>
        <NavRow first title="Privacy policy" icon="open-outline" onPress={() => void Linking.openURL('https://interested.alumniindia.com/privacy')} />
        <NavRow title="Help, or close my account" icon="open-outline" onPress={() => void Linking.openURL('https://interested.alumniindia.com/contact')} />
      </Card>
      <Button title="Sign out of this phone" variant="secondary" onPress={() => void signOut()} />
      <View style={{ alignItems: 'center', gap: space.sm, marginTop: space.lg }}>
        <Wordmark height={34} />
        <Eyebrow>{APP.name}, version {APP_VERSION}</Eyebrow>
      </View>
    </Screen>
  );
}
