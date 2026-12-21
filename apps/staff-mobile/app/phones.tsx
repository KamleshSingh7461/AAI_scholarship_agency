import { useState } from 'react';
import { View } from 'react-native';
import { useAuth } from '@/auth/auth-context';
import { api } from '@/lib/api';
import { confirm } from '@/lib/confirm';
import { phoneLine, statusLabel } from '@/lib/format';
import type { StaffPhone } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { Badge, Button, Card, EmptyState, ErrorState, Loader } from '@/ui/components';
import { Screen } from '@/ui/screen';
import { Text } from '@/ui/text';
import { colors, space } from '@/ui/theme';
import { useToast } from '@/ui/toast';

/** Phones that are signed in: approve one for ID checks, take that back, or sign it out. */
export default function StaffPhones() {
  const { user, checkPhone } = useAuth();
  const toast = useToast();
  const { data, error, refreshing, reload, refresh } = useApi<StaffPhone[]>('/auth/phones');
  const [busy, setBusy] = useState<string | null>(null);

  const act = async (p: StaffPhone, path: string, body: object | undefined, done: string, ask?: [string, string, string]) => {
    if (ask && !(await confirm(...ask))) return;
    setBusy(p.id + path);
    try {
      await api(`/auth/phones/${p.id}/${path}`, { method: 'POST', body });
      toast(done);
      await Promise.all([reload(), p.user.id === user?.id ? checkPhone() : null]);
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(null);
    }
  };

  if (!data) return error ? <ErrorState message={error.message} onRetry={reload} /> : <Loader />;
  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <Text style={{ color: colors.slate600, lineHeight: 21 }}>Approve a phone only if you know it belongs to this person. An approved phone can open athletes’ ID documents, also those of children.</Text>
      {!data.length ? <EmptyState title="No phones" body="Nobody you manage is signed in to the app." /> : null}
      {data.map((p) => {
        const who = p.user.fullName ?? 'This person';
        return (
          <Card key={p.id}>
            <View style={{ flexDirection: 'row', gap: space.md, alignItems: 'flex-start' }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 16.5, fontWeight: '800' }}>{who}</Text>
                <Text style={{ fontSize: 13.5, color: colors.slate600, marginTop: 2 }}>{p.user.roles.map(statusLabel).join(', ')}</Text>
                <Text style={{ fontSize: 13.5, color: colors.slate500, marginTop: 6 }}>{p.name}</Text>
                <Text style={{ fontSize: 13, color: colors.slate500 }}>{phoneLine(p)}</Text>
              </View>
              {p.idChecks === 'ASKED' ? <Badge label="Asks for ID checks" tone="amber" /> : p.idChecks === 'APPROVED' ? <Badge label="ID checks on" tone="green" /> : null}
            </View>
            <View style={{ marginTop: space.md, gap: space.sm }}>
              {p.mayCheckIds && p.idChecks !== 'APPROVED' ? (
                <Button title="Approve for ID checks" loading={busy === `${p.id}id-checks`} onPress={() => void act(p, 'id-checks', { allow: true }, 'Phone approved')} />
              ) : null}
              {p.idChecks !== 'NONE' ? (
                <Button title={p.idChecks === 'ASKED' ? 'Refuse' : 'Turn off ID checks'} variant="secondary" onPress={() => void act(p, 'id-checks', { allow: false }, p.idChecks === 'ASKED' ? 'Request refused' : 'ID checks turned off')} />
              ) : null}
              <Button title="Sign out this phone" variant="ghost" loading={busy === `${p.id}sign-out`} onPress={() => void act(p, 'sign-out', undefined, 'Phone signed out', [`Sign out ${p.name}?`, `${who} is signed out on this phone at once.`, 'Sign out'])} />
            </View>
          </Card>
        );
      })}
    </Screen>
  );
}
