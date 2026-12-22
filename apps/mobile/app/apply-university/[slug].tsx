import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useAuth } from '@/auth/auth-context';
import { api, ApiError } from '@/lib/api';
import type { CatalogUniversity, MeResponse } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { Button, Card, ErrorState, Loader, Notice } from '@/ui/components';
import { UniversityMark } from '@/ui/crest';
import { Checkbox, TextField } from '@/ui/form';
import { Display, Eyebrow, Text } from '@/ui/text';
import { colors, space } from '@/ui/theme';
import { haptic } from '@/ui/toast';

/** Must match SHARE_CONSENT_VERSION and shareConsentText in packages/contracts/src/apply.ts (the server checks the version). */
const SHARE_CONSENT_VERSION = '2026-12-19';
function shareConsentText(university: string, minor: boolean) {
  const what = `may share ${minor ? "the athlete's" : 'my'} name, age, contact details, photo, city, class and sports record with ${university} for this application.`;
  return minor ? `I am the athlete's parent or guardian and I agree that Alumni Connect India ${what}` : `I agree that Alumni Connect India ${what}`;
}
const OPEN = ['NEW', 'IN_REVIEW', 'SENT', 'INTERESTED'];
interface UniversityRequest {
  id: string;
  universityId: string;
  status: string;
}
const ageOf = (dob: string | null) => {
  if (!dob) return null;
  const d = new Date(dob);
  const now = new Date();
  return now.getFullYear() - d.getFullYear() - (now < new Date(now.getFullYear(), d.getMonth(), d.getDate()) ? 1 : 0);
};

/**
 * "Apply here" for a university with no scholarship listed: the same request as the athlete portal. No ID documents
 * now; our team checks the profile and asks the university.
 */
export default function ApplyUniversityScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const router = useRouter();
  const { status } = useAuth();
  const authed = status === 'authenticated';
  const u = useApi<CatalogUniversity>(slug ? `/catalog/universities/${encodeURIComponent(slug)}` : null);
  const me = useApi<MeResponse>(authed ? '/athletes/me' : null);
  const requests = useApi<{ items: UniversityRequest[] }>(authed ? '/applications/mine/university-requests' : null);
  const [agree, setAgree] = useState(false);
  const [guardian, setGuardian] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [needMember, setNeedMember] = useState<string | null>(null);

  if (status === 'loading' || u.loading || (authed && (me.loading || requests.loading))) return <Loader />;
  if (!u.data) return <ErrorState message={u.error?.message ?? 'University not found.'} onRetry={u.reload} />;
  const loadError = authed ? (me.error ?? requests.error) : null;
  if (loadError) return <ErrorState message={loadError.message} onRetry={() => (me.reload(), requests.reload())} />;
  const uni = u.data;
  const existing = requests.data?.items.find((r) => r.universityId === uni.id && OPEN.includes(r.status));
  const age = ageOf(me.data?.profile.dateOfBirth ?? null);
  const minor = age !== null && age < 18;

  const submit = async () => {
    setError(null);
    if (!agree) return setError('Please tick the box to agree.');
    if (minor && guardian.trim().length < 2) return setError("Please enter the parent's or guardian's name.");
    setBusy(true);
    try {
      await api('/applications/mine/university-requests', {
        method: 'POST',
        body: { universityId: uni.id, consent: { accepted: true, version: SHARE_CONSENT_VERSION, guardianName: minor ? guardian.trim() : undefined } },
      });
      haptic('success');
      setSent(true);
      requests.reload();
    } catch (e) {
      const ae = e as ApiError;
      if (ae.code === 'MEMBERSHIP_REQUIRED') setNeedMember(ae.message);
      else setError(ae.message);
    } finally {
      setBusy(false);
    }
  };

  let body;
  if (!authed) {
    body = (
      <Card>
        <Text style={st.lead}>Log in with your mobile number to apply. It is free, and you do not need ID documents now.</Text>
        <Button title="Log in with mobile number" icon="arrow-forward" onPress={() => router.push('/login')} style={{ marginTop: space.lg }} />
      </Card>
    );
  } else if (sent || existing) {
    const interested = existing?.status === 'INTERESTED';
    body = (
      <View style={{ gap: space.lg }}>
        <Notice tone="green" title={interested ? `${uni.name} is interested` : sent ? 'Application sent' : 'You have already applied'}>
          <Text style={st.noticeText}>
            {interested ? 'Our team will contact you with the next step.' : 'Our team will check it and message you on WhatsApp.'}
          </Text>
        </Notice>
        <Button title="See my applications" icon="arrow-forward" onPress={() => router.push('/(tabs)/me')} />
        <Button title="Apply to another university" variant="secondary" onPress={() => router.dismissTo({ pathname: '/scholarships', params: { view: 'universities' } })} />
      </View>
    );
  } else if (me.data?.profile.status === 'REJECTED') {
    body = (
      <Notice tone="red" title="Your profile was not approved">
        <Text style={st.noticeText}>{me.data.profile.reviewRemarks ?? 'Please contact us for the details.'}</Text>
      </Notice>
    );
  } else if (needMember) {
    body = (
      <Card title="You have used your free applications">
        <Text style={st.lead}>{needMember} Members can apply to every university. You can also withdraw an application to free a place.</Text>
        <Button title="Become a member" icon="arrow-forward" onPress={() => router.push('/membership')} style={{ marginTop: space.lg }} />
      </Card>
    );
  } else {
    body = (
      <View style={{ gap: space.lg }}>
        <Text style={st.lead}>
          Our team checks your profile and takes it up with {uni.name}. It is free, and it does not confirm a scholarship or a seat: the university decides.
        </Text>
        <Card>
          <View style={{ gap: space.lg }}>
            {minor ? (
              <TextField
                label="Parent or guardian's name"
                required
                value={guardian}
                onChangeText={setGuardian}
                autoCapitalize="words"
                hint="You are under 18, so a parent or guardian must agree."
              />
            ) : null}
            <Checkbox checked={agree} onChange={setAgree}>
              {shareConsentText(uni.name, minor)}
            </Checkbox>
            {error ? <Notice tone="red" title={error} /> : null}
            <Button title="Send my application" icon="arrow-forward" loading={busy} onPress={submit} />
            <Text style={st.small}>No ID documents needed now.</Text>
          </View>
        </Card>
        <View style={st.steps}>
          {['We check your profile', 'We ask the university', 'You hear back on WhatsApp'].map((s, i) => (
            <View key={s} style={st.step}>
              <Display size={20} color={colors.brand600}>
                {`0${i + 1}`}
              </Display>
              <Text style={st.stepText}>{s}</Text>
            </View>
          ))}
        </View>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.paper }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen options={{ title: 'Apply' }} />
      <ScrollView contentContainerStyle={st.page} keyboardShouldPersistTaps="handled">
        <View style={st.head}>
          <UniversityMark u={uni} size={56} />
          <View style={{ flex: 1 }}>
            <Eyebrow color={colors.brand600}>Apply to</Eyebrow>
            <Display size={26} style={{ marginTop: 2 }}>
              {uni.name}
            </Display>
          </View>
        </View>
        {body}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const st = StyleSheet.create({
  page: { padding: space.lg, gap: space.lg, paddingBottom: space.xxl * 3 },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingBottom: space.lg, borderBottomWidth: 2, borderBottomColor: colors.ink },
  lead: { fontSize: 15, color: colors.slate700, lineHeight: 22 },
  noticeText: { fontSize: 14, color: colors.slate700, lineHeight: 20 },
  small: { fontSize: 13, color: colors.slate500, textAlign: 'center' },
  steps: { gap: space.sm },
  step: { flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: colors.chalk, borderRadius: 14, padding: space.md },
  stepText: { fontSize: 14.5, fontWeight: '700', color: colors.ink },
});
