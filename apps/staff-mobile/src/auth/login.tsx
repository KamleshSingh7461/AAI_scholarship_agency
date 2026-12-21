import { Image } from 'expo-image';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { normalizePhone } from '@aci/contracts';
import { useAuth } from '@/auth/auth-context';
import { api, type ApiError } from '@/lib/api';
import type { Channel, OtpChallenge } from '@/lib/types';
import { Button, Notice } from '@/ui/components';
import { Display, Text, TextInput } from '@/ui/text';
import { colors, radius, space } from '@/ui/theme';
import { haptic } from '@/ui/toast';

const LOGO = require('../../assets/icon.png');
const CHANNELS: [Channel, string][] = [
  ['WHATSAPP', 'WhatsApp'],
  ['SMS', 'SMS'],
  ['EMAIL', 'Email'],
];

/** Staff sign-in: a 6-digit code by WhatsApp or SMS, or by email once that email was confirmed. */
export function Login() {
  const { signIn, notice } = useAuth();
  const insets = useSafeAreaInsets();
  const [channel, setChannel] = useState<Channel>('WHATSAPP');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [challenge, setChallenge] = useState<OtpChallenge | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0);
  const codeRef = useRef<ComponentRef<typeof TextInput>>(null);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const run = async (fn: () => Promise<void>) => {
    if (busy) return;
    setError(null);
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      const { message, body } = e as ApiError;
      setError(body?.retryAfterSeconds ? `${message} (try again in ${body.retryAfterSeconds} seconds)` : message);
      haptic('error');
    } finally {
      setBusy(false);
    }
  };

  const send = () =>
    run(async () => {
      const to = channel === 'EMAIL' ? { email: email.trim() } : { phone: normalizePhone(phone) };
      if (!Object.values(to)[0]) throw new Error(channel === 'EMAIL' ? 'Enter your email address.' : 'Enter your 10-digit mobile number.');
      const c = await api<OtpChallenge>('/auth/otp/request', { body: { ...to, channel, audience: 'staff' } });
      setChallenge(c);
      setCode('');
      setWait(c.resendAfterSeconds);
      setTimeout(() => codeRef.current?.focus(), 150);
    });

  const verify = (value: string) =>
    run(async () => {
      try {
        await signIn(challenge!.challengeId, value);
        // An account that may not use the app comes back here with a notice.
        setChallenge(null);
      } catch (e) {
        setCode('');
        throw e;
      }
    });

  const onCode = (v: string) => {
    const digits = v.replace(/\D/g, '').slice(0, 6);
    setCode(digits);
    if (digits.length === 6) void verify(digits);
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.paper }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={[st.wrap, { paddingTop: insets.top + space.xxl }]} keyboardShouldPersistTaps="handled">
        <Image source={LOGO} style={st.logo} contentFit="contain" />
        {!challenge ? (
          <>
            <View>
              <Display size={38}>Staff sign-in</Display>
              <Text style={st.sub}>For the Alumni Connect India team. We send you a 6-digit code.</Text>
            </View>
            {notice ? <Notice tone="amber" title={notice} /> : null}
            <View style={{ gap: 6 }}>
              <Text style={st.label}>Send the code by</Text>
              <View style={st.choices} accessibilityRole="radiogroup">
                {CHANNELS.map(([v, label]) => (
                  <Pressable key={v} onPress={() => (haptic('select'), setChannel(v), setError(null))} accessibilityRole="radio" accessibilityState={{ checked: channel === v }} style={[st.choice, channel === v && st.choiceOn]}>
                    <Text style={[st.choiceText, channel === v && { color: colors.chalk }]}>{label}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
            <View style={{ gap: 6 }}>
              <Text style={st.label}>{channel === 'EMAIL' ? 'Email' : 'Mobile number'}</Text>
              {channel === 'EMAIL' ? (
                <TextInput key="email" style={st.input} value={email} onChangeText={setEmail} placeholder="you@example.com" placeholderTextColor={colors.slate400} keyboardType="email-address" autoCapitalize="none" autoComplete="email" onSubmitEditing={send} accessibilityLabel="Email" />
              ) : (
                <TextInput key="phone" style={st.input} value={phone} onChangeText={setPhone} placeholder="98765 43210" placeholderTextColor={colors.slate400} keyboardType="phone-pad" autoComplete="tel" onSubmitEditing={send} accessibilityLabel="Mobile number" maxLength={20} />
              )}
              <Text style={st.hint}>{channel === 'EMAIL' ? 'Works only after you confirmed this email in the web portal.' : 'The number your account was made with.'}</Text>
            </View>
            {error ? <Notice tone="red" title={error} /> : null}
            <Button title="Send code" onPress={send} loading={busy} />
          </>
        ) : (
          <>
            <View>
              <Display size={38}>Enter the code</Display>
              <Text style={st.sub}>If {challenge.maskedPhone ?? challenge.maskedEmail} belongs to a staff account, a code is on its way.</Text>
            </View>
            <TextInput ref={codeRef} style={[st.input, st.code]} value={code} onChangeText={onCode} keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" maxLength={6} accessibilityLabel="6-digit code" />
            {__DEV__ && challenge.devCode ? <Text style={st.hint}>Local test code: {challenge.devCode}</Text> : null}
            {error ? <Notice tone="red" title={error} /> : null}
            <Button title="Sign in" onPress={() => void verify(code)} loading={busy} disabled={code.length !== 6} />
            <View style={st.links}>
              <Text style={st.link} onPress={() => (setChallenge(null), setError(null))} accessibilityRole="button">
                Back
              </Text>
              {wait > 0 ? <Text style={st.hint}>New code in {wait} s</Text> : <Text style={st.link} onPress={() => void send()} accessibilityRole="button">Send a new code</Text>}
            </View>
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const st = StyleSheet.create({
  wrap: { padding: space.xl, gap: space.xl, width: '100%', maxWidth: 480, alignSelf: 'center' },
  logo: { width: 56, height: 56, borderRadius: radius.md },
  sub: { fontSize: 15.5, color: colors.slate600, lineHeight: 22, marginTop: space.sm },
  label: { fontSize: 14, fontWeight: '600' },
  hint: { fontSize: 13, color: colors.slate500, lineHeight: 18 },
  input: { height: 56, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.chalk, paddingHorizontal: space.lg, fontSize: 18, fontWeight: '600', color: colors.ink },
  code: { fontSize: 28, letterSpacing: 10, textAlign: 'center', height: 64 },
  choices: { flexDirection: 'row', gap: space.sm },
  choice: { flex: 1, minHeight: 48, borderRadius: radius.sm, borderWidth: 1.5, borderColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  choiceOn: { backgroundColor: colors.ink },
  choiceText: { fontSize: 15, fontWeight: '700' },
  links: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  link: { fontSize: 15, fontWeight: '700', color: colors.brand700, paddingVertical: space.sm },
});
