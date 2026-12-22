import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { type Href, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { HOME_COUNTRY, normalizePhone, splitE164, toE164 } from '@aci/contracts';
import { CountryCode, phonePlaceholder, phoneProblem } from '@/ui/country-code';
import { useAuth } from '@/auth/auth-context';
import { ApiError, requestOtp } from '@/lib/api';
import type { OtpChallenge } from '@/lib/types';
import { Button, Notice } from '@/ui/components';
import { Display, Eyebrow, Text, TextInput } from '@/ui/text';
import { colors, fonts, radius, space } from '@/ui/theme';
import { haptic, useToast } from '@/ui/toast';

type Channel = 'WHATSAPP' | 'SMS';
const LOGO = require('../assets/icon.png');

/** Passwordless login: mobile number, then a 6-digit code by WhatsApp (default) or SMS. New numbers get an athlete account. */
export default function LoginScreen() {
  const router = useRouter();
  const toast = useToast();
  const { signIn } = useAuth();
  // A shared invite link can open the app at /login?ref=CODE.
  // The start quiz and welcome screen open /login?phone=…, and apply pages pass ?next=… to come back after login.
  const params = useLocalSearchParams<{ ref?: string; phone?: string; next?: string }>();
  const next = typeof params.next === 'string' && params.next.startsWith('/') && !params.next.startsWith('//') ? params.next : null;
  const [referral, setReferral] = useState(() => (typeof params.ref === 'string' ? params.ref.toUpperCase().slice(0, 20) : ''));
  const [showReferral, setShowReferral] = useState(() => !!params.ref);
  const [given] = useState(() => {
    const e164 = typeof params.phone === 'string' ? normalizePhone(params.phone) : null;
    return e164 ? splitE164(e164) : null;
  });
  const [country, setCountry] = useState(given?.country.iso ?? HOME_COUNTRY);
  const [phone, setPhone] = useState(given?.national ?? '');
  const abroad = country !== HOME_COUNTRY;
  const [channel, setChannel] = useState<Channel>('WHATSAPP');
  const [challenge, setChallenge] = useState<OtpChallenge | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [phoneFocus, setPhoneFocus] = useState(false);
  const codeRef = useRef<ComponentRef<typeof TextInput>>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const send = async (ch: Channel = channel) => {
    setError(null);
    const e164 = toE164(country, phone);
    if (!e164) {
      setError(phoneProblem(country));
      haptic('error');
      return;
    }
    setLoading(true);
    try {
      const r = await requestOtp(e164, ch);
      setChallenge(r);
      setChannel(r.channel);
      setCode('');
      setCooldown(r.resendAfterSeconds);
      haptic('success');
      setTimeout(() => codeRef.current?.focus(), 150);
    } catch (err) {
      const e = err as ApiError;
      setError(e.body?.retryAfterSeconds ? `${e.message} (try again in ${e.body.retryAfterSeconds}s)` : e.message);
      haptic('error');
    } finally {
      setLoading(false);
    }
  };

  // A number handed over from the quiz or the welcome screen: send the code at once (asked for once, not twice).
  const autoSent = useRef(false);
  useEffect(() => {
    if (autoSent.current || typeof params.phone !== 'string' || !params.phone) return;
    autoSent.current = true;
    void send();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const verify = async (value = code) => {
    if (!challenge || value.length !== 6) return;
    setError(null);
    setLoading(true);
    try {
      const { isNewUser } = await signIn(challenge.challengeId, value, referral || undefined);
      toast(isNewUser ? 'Welcome! Your athlete account is ready.' : 'Welcome back!');
      // Back to the page that asked for the login, if any. Otherwise new athletes see the scholarships and universities first;
      // their details are asked when they apply.
      router.dismissTo((next ?? (isNewUser ? '/scholarships' : '/me')) as Href);
    } catch (err) {
      setError((err as Error).message);
      haptic('error');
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
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.paper }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={st.wrap} keyboardShouldPersistTaps="handled">
        <Image source={LOGO} style={st.logo} contentFit="contain" />
        {!challenge ? (
          <>
            <View>
              <Eyebrow color={colors.brand600}>Free · takes 1 minute</Eyebrow>
              <Display size={40} style={{ marginTop: space.sm }}>
                Register free or log in
              </Display>
              <Text style={st.sub}>Enter your mobile number. We send you a 6-digit code on WhatsApp or SMS. No password needed.</Text>
            </View>

            <View style={{ gap: 6 }}>
              <Text style={st.label}>Mobile number</Text>
              <View style={[st.phoneBox, phoneFocus && st.phoneFocus]}>
                <CountryCode
                  iso={country}
                  onChange={(iso) => {
                    setCountry(iso);
                    setError(null);
                    if (iso !== HOME_COUNTRY) setChannel('WHATSAPP');
                  }}
                />
                <View style={st.ccRule} />
                <TextInput
                  style={st.phoneInput}
                  value={phone}
                  onChangeText={setPhone}
                  onFocus={() => setPhoneFocus(true)}
                  onBlur={() => setPhoneFocus(false)}
                  placeholder={phonePlaceholder(country)}
                  placeholderTextColor={colors.slate400}
                  keyboardType="phone-pad"
                  autoComplete="tel"
                  textContentType="telephoneNumber"
                  autoFocus
                  returnKeyType="send"
                  onSubmitEditing={() => send()}
                  accessibilityLabel="Mobile number"
                  maxLength={20}
                />
              </View>
              <Text style={st.hint}>{abroad ? 'We send the code on WhatsApp, so this number must have WhatsApp.' : 'Not in India? Tap +91 to choose your country.'}</Text>
            </View>

            {/* SMS from our Indian route does not reach other countries. */}
            <View style={[{ gap: 6 }, abroad && { display: 'none' }]}>
              <Text style={st.label}>Send the code by</Text>
              <View style={st.choices} accessibilityRole="radiogroup">
                {(
                  [
                    ['WHATSAPP', 'WhatsApp', 'logo-whatsapp'],
                    ['SMS', 'SMS', 'chatbox-ellipses-outline'],
                  ] as const
                ).map(([v, label, icon]) => {
                  const on = channel === v;
                  return (
                    <Pressable
                      key={v}
                      onPress={() => (haptic('select'), setChannel(v))}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: on }}
                      style={[st.choice, on && st.choiceOn]}
                    >
                      <Ionicons name={icon} size={20} color={on ? colors.chalk : colors.ink} />
                      <Text style={[st.choiceText, on && { color: colors.chalk }]}>{label}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {showReferral ? (
              <View style={{ gap: 6 }}>
                <Text style={st.label}>Referral code</Text>
                <TextInput
                  style={st.refInput}
                  value={referral}
                  onChangeText={(v) => setReferral(v.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 20))}
                  placeholder="e.g. ARJUN4QS9"
                  placeholderTextColor={colors.slate400}
                  autoCapitalize="characters"
                  autoCorrect={false}
                  accessibilityLabel="Referral code"
                />
                <Text style={st.hint}>Only for new accounts: from the athlete or team member who invited you.</Text>
              </View>
            ) : (
              <Pressable onPress={() => setShowReferral(true)} hitSlop={10} accessibilityRole="button" style={{ alignSelf: 'flex-start' }}>
                <Text style={[st.link, st.linkStrong]}>Have a referral code?</Text>
              </Pressable>
            )}

            {error ? <Notice tone="red" title={error} /> : null}
            <Button title="Send code" icon="arrow-forward" onPress={() => send()} loading={loading} disabled={!phone.trim()} />
            <View style={st.safe}>
              <Ionicons name="shield-checkmark-outline" size={18} color={colors.accent700} />
              <Text style={st.safeText}>Codes expire in 5 minutes. Never share your code with anyone, including our staff.</Text>
            </View>
          </>
        ) : (
          <>
            <View>
              <Eyebrow color={colors.brand600}>Step 2 of 2</Eyebrow>
              <Display size={40} style={{ marginTop: space.sm }}>
                Enter your code
              </Display>
              <Text style={st.sub}>
                We sent a 6-digit code by {challenge.channel === 'WHATSAPP' ? 'WhatsApp' : 'SMS'} to <Text style={{ fontWeight: '800' }}>{challenge.maskedPhone}</Text>.
                {challenge.channel === 'WHATSAPP' && challenge.smsAvailable === false ? ' It arrives only if this number is on WhatsApp.' : ''}
              </Text>
            </View>

            {/* One real input (so SMS autofill and paste work), drawn as six boxes. */}
            <Pressable onPress={() => codeRef.current?.focus()} accessibilityLabel="6-digit code" style={st.cells}>
              {Array.from({ length: 6 }, (_, i) => {
                const active = i === Math.min(code.length, 5) && !loading;
                return (
                  <View key={i} style={[st.cell, code[i] ? st.cellFilled : null, active && st.cellActive, !!error && st.cellError]}>
                    <Text style={st.cellText}>{code[i] ?? ''}</Text>
                  </View>
                );
              })}
              <TextInput
                ref={codeRef}
                value={code}
                onChangeText={onCode}
                keyboardType="number-pad"
                autoComplete="sms-otp"
                textContentType="oneTimeCode"
                maxLength={6}
                style={st.hiddenInput}
                caretHidden
                accessibilityLabel="6-digit code"
              />
            </Pressable>

            {challenge.devCode ? (
              <Notice tone="amber" title={`Local development code: ${challenge.devCode}`}>
                Real deployments never show this.
              </Notice>
            ) : null}
            {error ? <Notice tone="red" title={error} /> : null}
            <Button title="Verify and continue" onPress={() => verify()} loading={loading} disabled={code.length !== 6} />

            <View style={st.links}>
              <Pressable onPress={() => (setChallenge(null), setError(null))} hitSlop={10} style={st.linkBtn}>
                <Ionicons name="arrow-back" size={16} color={colors.slate600} />
                <Text style={st.link}>Change number</Text>
              </Pressable>
              {cooldown > 0 ? (
                <Eyebrow>Resend in {cooldown}s</Eyebrow>
              ) : (
                <View style={{ flexDirection: 'row', gap: space.lg }}>
                  <Pressable onPress={() => send(challenge.channel)} hitSlop={10}>
                    <Text style={[st.link, st.linkStrong]}>Resend</Text>
                  </Pressable>
                  {challenge.channel === 'WHATSAPP' && challenge.smsAvailable === false ? null : (
                    <Pressable onPress={() => send(challenge.channel === 'WHATSAPP' ? 'SMS' : 'WHATSAPP')} hitSlop={10}>
                      <Text style={st.link}>Use {challenge.channel === 'WHATSAPP' ? 'SMS' : 'WhatsApp'}</Text>
                    </Pressable>
                  )}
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
  wrap: { padding: space.xl, gap: space.xl, paddingBottom: space.xxl },
  logo: { width: 56, height: 56, borderRadius: radius.md },
  sub: { fontSize: 15.5, color: colors.slate600, lineHeight: 22, marginTop: space.md },
  label: { fontSize: 14, fontWeight: '600', color: colors.ink },
  hint: { fontSize: 12.5, color: colors.slate500 },
  phoneBox: { flexDirection: 'row', alignItems: 'center', height: 58, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.chalk, paddingHorizontal: space.md },
  phoneFocus: { borderWidth: 2, borderColor: colors.ink, paddingHorizontal: space.md - 1 },
  ccRule: { width: 1, height: 26, backgroundColor: colors.lineStrong, marginHorizontal: space.md },
  phoneInput: { flex: 1, fontSize: 20, fontWeight: '600', color: colors.ink, letterSpacing: 0.5, height: '100%' },
  refInput: { height: 52, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.chalk, paddingHorizontal: space.md, fontSize: 17, fontWeight: '700', color: colors.ink, letterSpacing: 1 },
  choices: { flexDirection: 'row', gap: space.sm },
  choice: { flex: 1, minHeight: 52, borderRadius: radius.sm, borderWidth: 1.5, borderColor: colors.ink, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm },
  choiceOn: { backgroundColor: colors.ink },
  choiceText: { fontSize: 15, fontWeight: '700', color: colors.ink },
  safe: { flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' },
  safeText: { flex: 1, fontSize: 12.5, color: colors.slate500, lineHeight: 18 },
  cells: { flexDirection: 'row', gap: space.sm, justifyContent: 'space-between' },
  cell: { flex: 1, aspectRatio: 0.82, maxHeight: 68, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.chalk, alignItems: 'center', justifyContent: 'center' },
  cellFilled: { borderColor: colors.ink },
  cellActive: { borderWidth: 2, borderColor: colors.brand600 },
  cellError: { borderColor: colors.brand600 },
  cellText: { fontFamily: fonts.display, fontSize: 32, color: colors.ink },
  hiddenInput: { position: 'absolute', opacity: 0, width: '100%', height: '100%' },
  links: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  linkBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  link: { fontSize: 14.5, color: colors.slate600, fontWeight: '600' },
  linkStrong: { color: colors.brand700, fontWeight: '800' },
});
