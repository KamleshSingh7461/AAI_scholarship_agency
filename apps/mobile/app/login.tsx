import { useRouter } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { normalizePhone } from '@aci/contracts';
import { useAuth } from '@/auth/auth-context';
import { ApiError, requestOtp } from '@/lib/api';
import type { OtpChallenge } from '@/lib/types';
import { Button, Notice } from '@/ui/components';
import { colors, radius, space } from '@/ui/theme';

type Channel = 'WHATSAPP' | 'SMS';

/** Passwordless login: mobile number, then a 6-digit code by WhatsApp (default) or SMS. New numbers get an athlete account. */
export default function LoginScreen() {
  const router = useRouter();
  const { signIn } = useAuth();
  const [phone, setPhone] = useState('');
  const [channel, setChannel] = useState<Channel>('WHATSAPP');
  const [challenge, setChallenge] = useState<OtpChallenge | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const codeRef = useRef<ComponentRef<typeof TextInput>>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const send = async (ch: Channel = channel) => {
    setError(null);
    const e164 = normalizePhone(phone);
    if (!e164) {
      setError('Please enter a valid mobile number, for example 98765 43210.');
      return;
    }
    setLoading(true);
    try {
      const r = await requestOtp(e164, ch);
      setChallenge(r);
      setChannel(r.channel);
      setCode('');
      setCooldown(r.resendAfterSeconds);
      setTimeout(() => codeRef.current?.focus(), 100);
    } catch (err) {
      const e = err as ApiError;
      setError(e.body?.retryAfterSeconds ? `${e.message} (try again in ${e.body.retryAfterSeconds}s)` : e.message);
    } finally {
      setLoading(false);
    }
  };

  const verify = async (value = code) => {
    if (!challenge || value.length !== 6) return;
    setError(null);
    setLoading(true);
    try {
      await signIn(challenge.challengeId, value);
      router.dismissTo('/me');
    } catch (err) {
      setError((err as Error).message);
      setCode('');
      codeRef.current?.focus();
    } finally {
      setLoading(false);
    }
  };

  const onCode = (v: string) => {
    const digits = v.replace(/\D/g, '').slice(0, 6);
    setCode(digits);
    if (digits.length === 6) void verify(digits);
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={st.wrap} keyboardShouldPersistTaps="handled">
        {!challenge ? (
          <>
            <Text style={st.title}>Log in or sign up</Text>
            <Text style={st.sub}>Use your mobile number. We will send you a one-time code — there is no password.</Text>

            <Text style={st.label}>Mobile number</Text>
            <TextInput
              style={st.input}
              value={phone}
              onChangeText={setPhone}
              placeholder="98765 43210"
              placeholderTextColor={colors.slate400}
              keyboardType="phone-pad"
              autoComplete="tel"
              textContentType="telephoneNumber"
              autoFocus
              returnKeyType="send"
              onSubmitEditing={() => send()}
              accessibilityLabel="Mobile number"
            />
            <Text style={st.hint}>Indian numbers can be entered without +91.</Text>

            <Text style={[st.label, { marginTop: space.lg }]}>Send the code by</Text>
            <View style={st.choices}>
              {(
                [
                  ['WHATSAPP', 'WhatsApp'],
                  ['SMS', 'SMS'],
                ] as const
              ).map(([v, label]) => (
                <Pressable
                  key={v}
                  onPress={() => setChannel(v)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: channel === v }}
                  style={[st.choice, channel === v && st.choiceOn]}
                >
                  <Text style={[st.choiceText, channel === v && st.choiceTextOn]}>{label}</Text>
                </Pressable>
              ))}
            </View>

            {error ? <Notice tone="red" title={error} /> : null}
            <Button title="Send code" onPress={() => send()} loading={loading} disabled={!phone.trim()} />
            <Text style={st.fine}>Codes expire in 5 minutes. Never share your code with anyone, including our staff.</Text>
          </>
        ) : (
          <>
            <Text style={st.title}>Enter your code</Text>
            <Text style={st.sub}>
              We sent a 6-digit code by {challenge.channel === 'WHATSAPP' ? 'WhatsApp' : 'SMS'} to <Text style={{ fontWeight: '700', color: colors.ink }}>{challenge.maskedPhone}</Text>.
            </Text>
            <TextInput
              ref={codeRef}
              style={[st.input, st.code]}
              value={code}
              onChangeText={onCode}
              keyboardType="number-pad"
              autoComplete="sms-otp"
              textContentType="oneTimeCode"
              maxLength={6}
              placeholder="••••••"
              placeholderTextColor={colors.slate300}
              accessibilityLabel="6-digit code"
            />
            {challenge.devCode ? (
              <Notice tone="amber" title={`Local development code: ${challenge.devCode}`}>
                Real deployments never show this.
              </Notice>
            ) : null}
            {error ? <Notice tone="red" title={error} /> : null}
            <Button title="Verify and continue" onPress={() => verify()} loading={loading} disabled={code.length !== 6} />
            <View style={st.links}>
              <Pressable onPress={() => (setChallenge(null), setError(null))} hitSlop={8}>
                <Text style={st.link}>← Change number</Text>
              </Pressable>
              {cooldown > 0 ? (
                <Text style={st.muted}>Resend in {cooldown}s</Text>
              ) : (
                <View style={{ flexDirection: 'row', gap: space.lg }}>
                  <Pressable onPress={() => send(challenge.channel)} hitSlop={8}>
                    <Text style={[st.link, st.linkStrong]}>Resend</Text>
                  </Pressable>
                  <Pressable onPress={() => send(challenge.channel === 'WHATSAPP' ? 'SMS' : 'WHATSAPP')} hitSlop={8}>
                    <Text style={st.link}>Use {challenge.channel === 'WHATSAPP' ? 'SMS' : 'WhatsApp'}</Text>
                  </Pressable>
                </View>
              )}
            </View>
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const st = StyleSheet.create({
  wrap: { padding: space.xl, gap: space.md },
  title: { fontSize: 26, fontWeight: '800', color: colors.ink },
  sub: { fontSize: 15, color: colors.slate600, lineHeight: 21, marginBottom: space.md },
  label: { fontSize: 14, fontWeight: '600', color: colors.slate700 },
  input: { height: 52, borderRadius: radius.md, borderWidth: 1, borderColor: colors.slate300, backgroundColor: colors.white, paddingHorizontal: space.lg, fontSize: 18, color: colors.ink },
  code: { height: 64, fontSize: 30, fontWeight: '800', letterSpacing: 12, textAlign: 'center' },
  hint: { fontSize: 12, color: colors.slate500 },
  choices: { flexDirection: 'row', gap: space.sm, marginBottom: space.sm },
  choice: { flex: 1, height: 46, borderRadius: radius.md, borderWidth: 1, borderColor: colors.slate300, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.white },
  choiceOn: { borderColor: colors.brand500, backgroundColor: colors.brand50, borderWidth: 2 },
  choiceText: { fontSize: 15, fontWeight: '700', color: colors.slate600 },
  choiceTextOn: { color: colors.brand700 },
  fine: { fontSize: 12, color: colors.slate500, textAlign: 'center' },
  links: { flexDirection: 'row', justifyContent: 'space-between', marginTop: space.sm },
  link: { fontSize: 14, color: colors.slate600 },
  linkStrong: { color: colors.brand700, fontWeight: '700' },
  muted: { fontSize: 14, color: colors.slate400 },
});
