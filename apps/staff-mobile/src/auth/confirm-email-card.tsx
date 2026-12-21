import { useState } from 'react';
import { View } from 'react-native';
import { useAuth } from '@/auth/auth-context';
import { api } from '@/lib/api';
import { Button, Card } from '@/ui/components';
import { Field } from '@/ui/field';
import { Text } from '@/ui/text';
import { colors, space } from '@/ui/theme';
import { useToast } from '@/ui/toast';

/** An email an admin added works for signing in only after its owner typed the code sent to it. */
export function ConfirmEmailCard() {
  const { user, retry } = useAuth();
  const toast = useToast();
  const [challenge, setChallenge] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  if (done || !user?.email || user.emailConfirmed !== false) return null;
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };
  const send = () =>
    run(async () => {
      const r = await api<{ challengeId: string }>('/auth/me/email/code', { body: {} });
      setCode('');
      setChallenge(r.challengeId);
    });
  const check = () =>
    run(async () => {
      await api('/auth/me/email/confirm', { body: { challengeId: challenge, code } });
      toast('Email confirmed. You can sign in with it now.');
      setDone(true);
      retry();
    });
  return (
    <Card title="Is this your email?">
      <Text style={{ fontSize: 15.5, fontWeight: '700' }}>{user.email}</Text>
      <Text style={{ fontSize: 14.5, lineHeight: 21, color: colors.slate600, marginTop: 4 }}>
        {challenge ? 'We sent a code to this address.' : 'Confirm it, and you can also sign in with it. Until then only your mobile number works.'}
      </Text>
      <View style={{ gap: space.sm, marginTop: space.md }}>
        {challenge ? (
          <>
            <Field value={code} onChangeText={(t) => setCode(t.replace(/\D/g, ''))} maxLength={6} keyboardType="number-pad" textContentType="oneTimeCode" autoComplete="one-time-code" placeholder="6 digits" accessibilityLabel="Code from the email" />
            <Button title="Confirm" loading={busy} disabled={code.length !== 6} onPress={() => void check()} />
          </>
        ) : null}
        <Button title={challenge ? 'Send a new code' : 'Send me a code'} variant={challenge ? 'ghost' : 'secondary'} loading={busy && !challenge} onPress={() => void send()} />
      </View>
    </Card>
  );
}
