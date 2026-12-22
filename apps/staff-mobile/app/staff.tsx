import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { hasRole, rolesOf } from '@aci/contracts';
import { useAuth } from '@/auth/auth-context';
import { api } from '@/lib/api';
import { confirm } from '@/lib/confirm';
import { statusLabel } from '@/lib/format';
import type { Page, SessionUser } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { Badge, Button, Card, EmptyState, ErrorState, Loader } from '@/ui/components';
import { Screen } from '@/ui/screen';
import { Text, TextInput } from '@/ui/text';
import { colors, radius, space } from '@/ui/theme';
import { useToast } from '@/ui/toast';

/** For emergencies: sign a colleague out everywhere, or block the account. Everything else about staff is in the web portal. */
export default function BlockPerson() {
  const { user: me } = useAuth();
  const toast = useToast();
  const [typed, setTyped] = useState('');
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  useEffect(() => {
    const t = setTimeout(() => setQ(typed.trim()), 350);
    return () => clearTimeout(t);
  }, [typed]);
  const { data, error, refreshing, reload, refresh } = useApi<Page<SessionUser>>('/auth/users', { kind: 'staff', pageSize: 100, q: q || undefined });

  const act = async (u: SessionUser, call: () => Promise<unknown>, done: string, ask: [string, string, string]) => {
    if (!(await confirm(...ask))) return;
    setBusy(u.id);
    try {
      await call();
      toast(done);
      await reload();
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(null);
    }
  };

  // Only a super admin may touch an admin; the server refuses it too.
  const people = data?.items.filter((u) => u.id !== me?.id && (hasRole(me, 'SUPER_ADMIN') || !hasRole(u, 'SUPER_ADMIN', 'ADMIN')));
  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <TextInput value={typed} onChangeText={setTyped} placeholder="Search name or number" placeholderTextColor={colors.slate400} accessibilityLabel="Search staff" autoCorrect={false} style={{ height: 50, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.chalk, paddingHorizontal: space.lg, fontSize: 16, color: colors.ink }} />
      {!people ? error ? <ErrorState message={error.message} onRetry={reload} /> : <Loader /> : null}
      {people && !people.length ? <EmptyState title="Nobody found" body={q ? 'Check the spelling, or search by number.' : 'There is no staff that you manage.'} /> : null}
      {people?.map((u) => {
        const who = u.fullName ?? u.phone;
        const off = u.status === 'DISABLED';
        return (
          <Card key={u.id}>
            <View style={{ flexDirection: 'row', gap: space.md }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 16.5, fontWeight: '800' }}>{who}</Text>
                <Text style={{ fontSize: 13.5, color: colors.slate600, marginTop: 2 }}>{rolesOf(u).map(statusLabel).join(', ')}</Text>
              </View>
              {off ? <Badge status="DISABLED" /> : null}
            </View>
            {off ? (
              <Text style={{ fontSize: 13.5, color: colors.slate500, marginTop: space.sm }}>Turn the account on again in the web portal.</Text>
            ) : (
              <View style={{ marginTop: space.md, gap: space.sm }}>
                <Button title="Sign out everywhere" variant="secondary" disabled={busy === u.id} onPress={() => void act(u, () => api(`/auth/users/${u.id}/sessions/revoke`, { method: 'POST' }), `${who} is signed out`, [`Sign out ${who}?`, 'All their phones and browsers are signed out at once. They can sign in again with a code.', 'Sign out'])} />
                <Button title="Block this account" variant="ghost" disabled={busy === u.id} onPress={() => void act(u, () => api(`/auth/users/${u.id}`, { method: 'PATCH', body: { status: 'DISABLED' } }), `${who} is blocked`, [`Block ${who}?`, 'They are signed out at once and cannot sign in again until an admin turns the account on in the web portal.', 'Block'])} />
              </View>
            )}
          </Card>
        );
      })}
    </Screen>
  );
}
