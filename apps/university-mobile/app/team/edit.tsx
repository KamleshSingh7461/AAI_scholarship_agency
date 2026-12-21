import { Ionicons } from '@expo/vector-icons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { normalizePhone, UNIVERSITY_DUTY_TEXT, UNIVERSITY_STAFF_DUTIES } from '@aci/contracts';
import { api } from '@/lib/api';
import { confirm } from '@/lib/confirm';
import { TEAM, type Colleague, type TeamList } from '@/lib/team';
import { useApi } from '@/lib/use-api';
import { Button, Card, EmptyState, ErrorState, Loader } from '@/ui/components';
import { Field } from '@/ui/field';
import { Screen } from '@/ui/screen';
import { Text } from '@/ui/text';
import { colors, space } from '@/ui/theme';
import { useToast } from '@/ui/toast';

export default function EditColleague() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { data, error, reload } = useApi<TeamList>(id ? TEAM : null);
  if (!id) return <Form />;
  if (!data) return error ? <ErrorState message={error.message} onRetry={reload} /> : <Loader />;
  const who = data.items.find((x) => x.id === id);
  return who ? <Form who={who} /> : <EmptyState title="Not found" body="This login no longer exists." />;
}

function Form({ who }: { who?: Colleague }) {
  const toast = useToast();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [duties, setDuties] = useState<string[]>(who?.universityAccess ?? []);
  const [busy, setBusy] = useState<'save' | 'remove' | null>(null);
  const run = async (kind: 'save' | 'remove', path: string, body: object, done: string) => {
    setBusy(kind);
    try {
      await api(`${TEAM}${path}`, { body });
      toast(done);
      router.back();
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(null);
    }
  };
  const save = () =>
    who
      ? run('save', `/${who.id}/access`, { universityAccess: duties }, 'Saved. They have to sign in again.')
      : run('save', '', { fullName: name.trim(), phone: normalizePhone(phone), email: email.trim() || undefined, universityAccess: duties }, `${name.trim()} can now sign in`);
  const remove = async () => {
    if (await confirm(`Remove ${who!.fullName ?? 'this colleague'}?`, 'They are signed out at once and can no longer sign in. What they did stays on record.', 'Remove')) await run('remove', `/${who!.id}/remove`, {}, 'Login removed');
  };
  const toggle = (d: string) => setDuties((x) => (x.includes(d) ? x.filter((y) => y !== d) : [...x, d]));
  return (
    <Screen>
      <Stack.Screen options={{ title: who ? (who.fullName ?? 'Colleague') : 'Add a colleague' }} />
      {who ? null : (
        <Card>
          <View style={{ gap: space.lg }}>
            <Field label="Full name" maxLength={120} autoComplete="off" value={name} onChangeText={setName} />
            <Field label="Mobile number" hint="They sign in with this number and a code sent to it." keyboardType="phone-pad" maxLength={20} placeholder="98765 43210" value={phone} onChangeText={setPhone} />
            <Field label="Email (optional)" hint="For messages, and for sign-in once they confirm it." keyboardType="email-address" autoCapitalize="none" autoCorrect={false} value={email} onChangeText={setEmail} />
          </View>
        </Card>
      )}
      <Card title="What may this person do?" style={{ paddingBottom: space.sm }}>
        {UNIVERSITY_STAFF_DUTIES.map((d, i) => {
          const on = duties.includes(d);
          return (
            <Pressable key={d} onPress={() => toggle(d)} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={UNIVERSITY_DUTY_TEXT[d].label} style={{ flexDirection: 'row', gap: space.md, alignItems: 'center', paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderTopColor: colors.line }}>
              <Ionicons name={on ? 'checkbox' : 'square-outline'} size={26} color={on ? colors.ink : colors.slate400} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 15.5, fontWeight: '700' }}>{UNIVERSITY_DUTY_TEXT[d].label}</Text>
                <Text style={{ fontSize: 13.5, lineHeight: 19, color: colors.slate600 }}>{UNIVERSITY_DUTY_TEXT[d].hint}</Text>
              </View>
            </Pressable>
          );
        })}
      </Card>
      <Text style={{ fontSize: 13.5, lineHeight: 19, color: colors.slate500 }}>With nothing chosen they can look at applications, students and scholarships, without documents, contact details or changes.</Text>
      <Button title={who ? 'Save' : 'Add this colleague'} loading={busy === 'save'} disabled={!!busy || (!who && (name.trim().length < 2 || !normalizePhone(phone)))} onPress={() => void save()} />
      {who ? <Button title="Remove this login" variant="ghost" loading={busy === 'remove'} disabled={!!busy} onPress={() => void remove()} /> : null}
    </Screen>
  );
}
