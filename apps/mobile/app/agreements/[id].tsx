import { Ionicons } from '@expo/vector-icons';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AgreementText } from '@/agreements/agreement-text';
import { api, ApiError } from '@/lib/api';
import type { EnvelopeDetail } from '@/lib/types';
import { openDocument } from '@/lib/upload';
import { useApi } from '@/lib/use-api';
import { AGREEMENT_LABEL } from '@/profile/options';
import { Button, ErrorState, Loader, Notice } from '@/ui/components';
import { Checkbox, TextField } from '@/ui/form';
import { Display, Eyebrow, Text, TextInput } from '@/ui/text';
import { colors, fonts, radius, shadow, space } from '@/ui/theme';
import { haptic, useToast } from '@/ui/toast';

const OPEN = ['SENT', 'VIEWED'];

/**
 * Read and sign one agreement. In-app signing (the live setup): typed name(s) + consent + a one-time code sent to the
 * signer's phone; the server stamps the signatures and a certificate page into the PDF. DocuSign (if ever switched on)
 * opens its own signing page instead.
 */
export default function SignScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const q = useApi<EnvelopeDetail>(id ? `/esign/envelopes/mine/${id}` : null);
  const [typed, setTyped] = useState('');
  const [guardianTyped, setGuardianTyped] = useState('');
  const [agree, setAgree] = useState(false);
  const [sent, setSent] = useState<{ channel: string; maskedPhone: string } | null>(null);
  const [otp, setOtp] = useState('');
  const [resendIn, setResendIn] = useState(0);
  const [sending, setSending] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [declining, setDeclining] = useState(false);
  const [reason, setReason] = useState('');
  const [readToEnd, setReadToEnd] = useState(false);
  const started = useRef(false);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const otpRef = useRef<ComponentRef<typeof TextInput>>(null);

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((v) => v - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  // Opening the agreement starts the signing session (marks it "viewed" and is logged in the audit trail).
  const e = q.data;
  useEffect(() => {
    if (!e || started.current || !OPEN.includes(e.status)) return;
    started.current = true;
    api<{ url: string; provider: string }>(`/esign/envelopes/mine/${e.id}/session`, { method: 'POST', body: { as: 'signer' } })
      .then(async (r) => {
        if (r.provider === 'DOCUSIGN' && r.url) {
          await WebBrowser.openBrowserAsync(r.url);
          await api(`/esign/envelopes/mine/${e.id}/sync`, { method: 'POST', body: {} }).catch(() => undefined);
          await q.refresh();
        }
      })
      .catch(() => undefined);
  }, [e, q]);

  if (q.loading && !e) return <Loader label="Opening agreement" />;
  if (!e) return <ErrorState message={q.error?.message ?? 'Agreement not found.'} onRetry={q.reload} />;

  const open = OPEN.includes(e.status);
  const needsCode = e.provider === 'INAPP';
  const nameOk = typed.trim().toLowerCase() === (e.signerName ?? '').trim().toLowerCase();
  const guardianOk = !e.guardian || guardianTyped.trim().toLowerCase() === e.guardian.name.trim().toLowerCase();
  const namesReady = agree && nameOk && guardianOk;
  const canSign = namesReady && (!needsCode || otp.length === 6);

  const sendCode = async () => {
    setSending(true);
    setError(null);
    try {
      const r = await api<{ channel: string; maskedPhone: string; resendAfterSeconds: number }>(`/esign/envelopes/mine/${e.id}/otp`, { method: 'POST', body: {} });
      setSent({ channel: r.channel, maskedPhone: r.maskedPhone });
      setResendIn(r.resendAfterSeconds ?? 30);
      setOtp('');
      haptic('success');
      setTimeout(() => {
        scrollRef.current?.scrollToEnd({ animated: true });
        otpRef.current?.focus();
      }, 250);
    } catch (err) {
      const ae = err as ApiError;
      setError(ae.body?.retryAfterSeconds ? `${ae.message} (${ae.body.retryAfterSeconds}s)` : ae.message);
      haptic('error');
    } finally {
      setSending(false);
    }
  };

  const sign = async () => {
    setBusy(true);
    setError(null);
    try {
      await api(`/esign/envelopes/mine/${e.id}/sign`, {
        method: 'POST',
        body: { typedName: typed.trim(), guardianTypedName: guardianTyped.trim() || undefined, agree, otp: needsCode ? otp : undefined },
      });
      toast('Signed! A copy is saved in your documents.');
      router.back();
    } catch (err) {
      setError((err as Error).message);
      haptic('error');
      if ((err as ApiError).code === 'OTP_USED' || (err as ApiError).code === 'OTP_EXPIRED' || (err as ApiError).code === 'OTP_LOCKED') setSent(null);
    } finally {
      setBusy(false);
    }
  };

  const decline = () =>
    Alert.alert('Decline this agreement?', 'Your scholarship cannot start without both agreements. Our team will contact you.', [
      { text: 'Keep it', style: 'cancel' },
      {
        text: 'Decline',
        style: 'destructive',
        onPress: async () => {
          try {
            await api(`/esign/envelopes/mine/${e.id}/decline`, { method: 'POST', body: { reason: reason.trim() } });
            toast('You declined this agreement. Our team will contact you.', 'info');
            router.back();
          } catch (err) {
            Alert.alert('Could not decline', (err as Error).message);
          }
        },
      },
    ]);

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.paper }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}>
      <Stack.Screen options={{ title: AGREEMENT_LABEL[e.agreementType] ?? 'Agreement' }} />
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={[st.wrap, { paddingBottom: insets.bottom + space.xxl }]}
        keyboardShouldPersistTaps="handled"
        onScroll={({ nativeEvent: n }) => {
          if (!readToEnd && n.contentOffset.y + n.layoutMeasurement.height >= n.contentSize.height - 600) setReadToEnd(true);
        }}
        scrollEventThrottle={200}
      >
        <View style={st.meta}>
          <Eyebrow>{e.content.reference ? `Ref. ${e.content.reference}` : e.content.title}</Eyebrow>
          {e.unsignedDocumentId ? (
            <Pressable onPress={() => openDocument(e.unsignedDocumentId!).catch((err) => Alert.alert('Could not open', (err as Error).message))} hitSlop={8} style={st.pdf} accessibilityRole="button">
              <Ionicons name="download-outline" size={16} color={colors.ink} />
              <Text style={st.pdfText}>PDF</Text>
            </Pressable>
          ) : null}
        </View>

        <View style={st.paper}>
          <AgreementText body={e.content.body} companyName={e.content.companyName} letterhead={e.content.letterhead} />
          <Text style={st.hash}>
            Document fingerprint (SHA-256): {e.content.sha256}. It identifies this exact text and is recorded with your signature.
          </Text>
        </View>

        {open ? (
          <View style={st.panel}>
            <Eyebrow color={colors.brand600}>Sign this agreement</Eyebrow>
            <Display size={28}>Your signature</Display>
            {!readToEnd ? (
              <Pressable onPress={() => scrollRef.current?.scrollToEnd({ animated: true })} style={st.readHint}>
                <Ionicons name="arrow-down" size={16} color={colors.amber} />
                <Text style={st.readHintText}>Please read the whole agreement above before signing.</Text>
              </Pressable>
            ) : null}

            <SignatureField label={`Type your full name exactly as "${e.signerName}"`} value={typed} onChange={setTyped} placeholder={e.signerName ?? ''} ok={nameOk} />
            {e.guardian ? (
              <SignatureField
                label={`Parent / guardian (${e.guardian.name}) types their full name`}
                hint="Your guardian must be with you and sign in person."
                value={guardianTyped}
                onChange={setGuardianTyped}
                placeholder={e.guardian.name}
                ok={guardianOk}
              />
            ) : null}
            <Checkbox checked={agree} onChange={setAgree}>
              I have read this agreement. I agree to sign it electronically and that my typed name is my legal signature.
            </Checkbox>

            {needsCode ? (
              <View style={st.codeBox}>
                <Text style={st.codeTitle}>Confirm it is you</Text>
                {!sent ? (
                  <>
                    <Text style={st.muted}>We will send a 6-digit code to your registered phone to confirm your signature.</Text>
                    <Button title="Send code" variant="dark" icon="chatbox-ellipses-outline" onPress={sendCode} loading={sending} disabled={!namesReady} />
                    {!namesReady ? <Text style={st.hint}>Type your name{e.guardian ? 's' : ''} exactly as shown and tick the box first.</Text> : null}
                  </>
                ) : (
                  <>
                    <Text style={st.muted}>
                      Code sent by {sent.channel === 'WHATSAPP' ? 'WhatsApp' : 'SMS'} to <Text style={{ fontWeight: '800' }}>{sent.maskedPhone}</Text>. Valid for 10 minutes.
                    </Text>
                    <TextInput
                      ref={otpRef}
                      value={otp}
                      onChangeText={(v) => setOtp(v.replace(/\D/g, '').slice(0, 6))}
                      keyboardType="number-pad"
                      autoComplete="sms-otp"
                      textContentType="oneTimeCode"
                      maxLength={6}
                      placeholder="••••••"
                      placeholderTextColor={colors.slate300}
                      style={st.otp}
                      accessibilityLabel="Signing code"
                    />
                    <Pressable onPress={sendCode} disabled={resendIn > 0 || sending} hitSlop={8}>
                      <Text style={[st.resend, (resendIn > 0 || sending) && { color: colors.slate400 }]}>{resendIn > 0 ? `Resend in ${resendIn}s` : 'Resend code'}</Text>
                    </Pressable>
                  </>
                )}
              </View>
            ) : null}

            {error ? <Notice tone="red" title={error} /> : null}
            <Button title="Sign agreement" icon="create-outline" onPress={sign} loading={busy} disabled={!canSign} />

            {declining ? (
              <View style={{ gap: space.sm }}>
                <TextField label="Why are you declining?" value={reason} onChangeText={setReason} multiline maxLength={500} hint="So our team can help." />
                <Button title="Decline agreement" variant="secondary" onPress={decline} disabled={reason.trim().length < 3} />
                <Button title="Cancel" variant="ghost" onPress={() => setDeclining(false)} />
              </View>
            ) : (
              <Button title="Decline to sign" variant="ghost" onPress={() => setDeclining(true)} />
            )}
          </View>
        ) : (
          <Notice tone={e.status === 'SIGNED' || e.status === 'COMPLETED' ? 'green' : 'gray'} title={`This agreement is ${e.status.toLowerCase()}`}>
            {e.signedDocumentId ? 'Your signed copy is in Documents.' : ''}
          </Notice>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function SignatureField({ label, hint, value, onChange, placeholder, ok }: { label: string; hint?: string; value: string; onChange: (v: string) => void; placeholder: string; ok: boolean }) {
  return (
    <View style={{ gap: 6 }}>
      <View style={[st.sigLine, ok && { borderBottomColor: colors.accent600 }]}>
        <TextInput value={value} onChangeText={onChange} placeholder={placeholder} placeholderTextColor={colors.slate300} autoCapitalize="words" autoCorrect={false} style={st.sigInput} accessibilityLabel={label} />
        {ok ? <Ionicons name="checkmark-circle" size={22} color={colors.accent600} /> : null}
      </View>
      <Text style={st.sigLabel}>{label}</Text>
      {hint ? <Text style={st.hint}>{hint}</Text> : null}
    </View>
  );
}

const st = StyleSheet.create({
  wrap: { padding: space.lg, gap: space.lg },
  meta: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  pdf: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1.5, borderColor: colors.ink, borderRadius: radius.sm, paddingHorizontal: 10, paddingVertical: 6 },
  pdfText: { fontSize: 13, fontWeight: '800', color: colors.ink },
  paper: { backgroundColor: colors.chalk, borderRadius: radius.md, padding: space.xl, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line, ...shadow },
  hash: { fontSize: 11, color: colors.slate500, marginTop: space.xl, lineHeight: 16 },
  panel: { backgroundColor: colors.chalk, borderRadius: radius.md, padding: space.xl, gap: space.lg, borderTopWidth: 4, borderTopColor: colors.brand600, ...shadow },
  readHint: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#f8ecd4', borderRadius: radius.sm, padding: space.md },
  readHintText: { flex: 1, fontSize: 13, color: '#7a4b00', fontWeight: '600' },
  sigLine: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: 2, borderBottomColor: colors.ink, paddingBottom: 4 },
  sigInput: { flex: 1, fontFamily: Platform.select({ ios: 'Georgia', android: 'serif', default: 'Georgia, serif' }), fontStyle: 'italic', fontSize: 24, color: colors.ink, paddingVertical: 6 },
  sigLabel: { fontSize: 12.5, color: colors.slate600, fontWeight: '600' },
  hint: { fontSize: 12.5, color: colors.slate500 },
  muted: { fontSize: 14, color: colors.slate600, lineHeight: 20 },
  codeBox: { gap: space.md, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: space.lg },
  codeTitle: { fontSize: 16, fontWeight: '800', color: colors.ink },
  otp: { height: 60, borderRadius: radius.sm, borderWidth: 2, borderColor: colors.ink, backgroundColor: colors.chalk, textAlign: 'center', fontSize: 30, letterSpacing: 12, fontFamily: fonts.display, color: colors.ink },
  resend: { fontSize: 14, fontWeight: '700', color: colors.brand700 },
});
