import { OPEN_REQUEST_STATUSES, SHARE_CONSENT_VERSION, shareConsentText } from '@aci/contracts';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApplyBasics } from '@/apply/apply-basics';
import type { UniversityRequest } from '@/apply/university-apply';
import { useAuth } from '@/auth/auth-context';
import { ApiError, api } from '@/lib/api';
import { absoluteApiUrl } from '@/lib/config';
import { money } from '@/lib/format';
import type { Application, CatalogProgram, MeResponse, Page, UniversityDetail } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { freeUsage, usageFull } from '@/membership/limit-pitch';
import { inr, limitText, type MembershipView } from '@/membership/promo';
import { Button, Card, ErrorState, Loader, Notice } from '@/ui/components';
import { Checkbox } from '@/ui/form';
import { Display, Eyebrow, Text } from '@/ui/text';
import { colors, fonts, radius, shadow, space } from '@/ui/theme';
import { haptic } from '@/ui/toast';

/**
 * Direct university application flow for `/universities/[slug]/apply`: keeps the chosen university across login,
 * asks only for missing short basics (`useApplyBasics`), and sends a university request without upfront ID docs.
 */
export default function UniversityApplyScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { status } = useAuth();
  const authed = status === 'authenticated';

  const uni = useApi<UniversityDetail>(slug ? `/catalog/universities/${encodeURIComponent(slug)}` : null);
  const programs = useApi<Page<CatalogProgram>>(slug ? '/catalog/programs' : null, { university: slug, pageSize: 50 });
  const me = useApi<MeResponse>(authed ? '/athletes/me' : null);
  const requests = useApi<{ items: UniversityRequest[] }>(authed ? '/applications/mine/university-requests' : null);
  const ms = useApi<MembershipView>(authed ? '/marketing/membership' : null);
  const apps = useApi<Page<Application>>(authed ? '/applications/mine' : null, { pageSize: 50 });
  useFocusEffect(
    useCallback(() => {
      if (!authed) return;
      void me.refresh();
      void requests.refresh();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [authed]),
  );
  const [sent, setSent] = useState(false);

  if (status === 'loading' || (uni.loading && !uni.data) || (programs.loading && !programs.data)) return <Loader />;
  if (uni.error && !uni.data) return <ErrorState message={uni.error.message} onRetry={uni.reload} />;
  const u = uni.data;
  if (!u) return <ErrorState message="University not found." onRetry={uni.reload} />;

  if (authed && (me.loading || requests.loading || ms.loading || apps.loading) && (!me.data || !requests.data)) {
    return <Loader />;
  }
  const loadError = authed ? (me.error ?? requests.error ?? apps.error) : null;
  if (loadError) {
    return <ErrorState message={loadError.message} onRetry={() => (me.reload(), requests.reload(), apps.reload(), ms.reload())} />;
  }

  const progs = programs.data?.items ?? [];
  const request = requests.data?.items.find((r) => r.universityId === u.id);
  const open = !!request && OPEN_REQUEST_STATUSES.includes(request.status);
  const logo = absoluteApiUrl(u.logoUrl);

  return (
    <>
      <Stack.Screen options={{ title: open || sent ? 'Application' : 'Apply' }} />
      <ScrollView contentContainerStyle={[st.wrap, { paddingBottom: insets.bottom + space.xxl }]} keyboardShouldPersistTaps="handled">
        <View style={st.header}>
          <View style={st.logoBox}>{logo ? <Image source={logo} style={st.logo} contentFit="contain" /> : <Ionicons name="school" size={26} color={colors.brand600} />}</View>
          <View style={{ flex: 1 }}>
            <Eyebrow color={colors.brand600}>{open || sent ? 'Application' : 'Apply to'}</Eyebrow>
            <Display size={24} style={{ marginTop: 2 }}>
              {u.name}
            </Display>
            <Text style={st.place}>{[u.city, u.state].filter(Boolean).join(', ') || 'India'}</Text>
          </View>
        </View>

        {!authed ? (
          <Notice
            tone="amber"
            title="Log in to apply"
            action={<Button title="Log in with mobile number" icon="arrow-forward" onPress={() => router.push({ pathname: '/login', params: { next: `/universities/${u.slug}/apply` } })} />}
          >
            Use your mobile number. It is free to apply, and ID documents come later.
          </Notice>
        ) : open || sent ? (
          <SentState me={me.data!} university={u.name} justNow={sent} interested={request?.status === 'INTERESTED'} />
        ) : me.data!.profile.status === 'REJECTED' ? (
          <Notice tone="red" title="Your profile was not approved">
            {me.data!.profile.reviewRemarks ?? 'Please contact us for the details.'}
          </Notice>
        ) : progs.length > 0 ? (
          <View style={{ gap: space.md }}>
            <Display size={20}>Choose a scholarship to apply for</Display>
            {progs.map((p) => (
              <Pressable key={p.id} onPress={() => router.push({ pathname: '/programme/[id]', params: { id: p.id } })} style={({ pressed }) => [st.progRow, pressed && { opacity: 0.85 }]} accessibilityRole="button">
                <View style={{ flex: 1 }}>
                  <Text style={st.progName}>{p.name}</Text>
                  <Text style={st.place}>
                    {money(p.benefitsInr.totalValue)} over {p.durationYears} years
                  </Text>
                </View>
                <Ionicons name="arrow-forward" size={18} color={colors.brand600} />
              </Pressable>
            ))}
          </View>
        ) : (
          <ApplyForm
            u={u}
            me={me.data!}
            membership={ms.data ?? null}
            applications={apps.data?.items ?? []}
            requests={requests.data?.items ?? []}
            onSaved={() => void me.refresh()}
            onSent={() => {
              setSent(true);
              void requests.refresh();
            }}
          />
        )}
      </ScrollView>
    </>
  );
}

function ApplyForm({
  u,
  me,
  membership,
  applications,
  requests,
  onSaved,
  onSent,
}: {
  u: UniversityDetail;
  me: MeResponse;
  membership: MembershipView | null;
  applications: Application[];
  requests: UniversityRequest[];
  onSaved: () => void;
  onSent: () => void;
}) {
  const router = useRouter();
  const [localMe, setLocalMe] = useState(me);
  const basics = useApplyBasics(localMe, (r) => {
    setLocalMe(r);
    onSaved();
  });
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needMember, setNeedMember] = useState(false);

  const used = freeUsage(applications, requests);
  const full = needMember || (membership && !membership.member && usageFull(membership.limits, used));

  if (full) {
    const limitSummary = membership ? limitText(membership.limits) : null;
    return (
      <Card title="You have used your free applications">
        <Text style={st.body}>
          {limitSummary ? `A free account can apply to ${limitSummary}. ` : ''}Members can apply to every university. You can also withdraw an application to free a place.
        </Text>
        <View style={{ gap: space.sm, marginTop: space.md }}>
          <Button
            title={`Become a member${membership ? ` · ${inr(membership.price.amountInr)}/yr` : ''}`}
            onPress={() => router.push('/membership')}
          />
          <Button title="See my applications" variant="secondary" onPress={() => router.push('/me')} />
        </View>
      </Card>
    );
  }

  const submit = async () => {
    setError(null);
    if (!basics.hasPhoto) return setError('Please add your photo');
    if (!agree) return setError('Please tick the box to share your details with this university.');
    setBusy(true);
    try {
      await basics.save();
      await api('/applications/mine/university-requests', {
        method: 'POST',
        body: {
          universityId: u.id,
          consent: { accepted: true, version: SHARE_CONSENT_VERSION, guardianName: basics.minor ? basics.guardianName : undefined },
        },
      });
      haptic('success');
      onSent();
    } catch (e) {
      haptic('error');
      const ae = e as ApiError;
      if (ae.body?.code === 'MEMBERSHIP_REQUIRED') setNeedMember(true);
      else setError(ae.message);
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: space.lg }}>
      <Text style={st.body}>
        {basics.fields ? 'Fill in this short form and send it. ' : 'We have your details. '}
        Our team checks it and takes it up with the university. It is free, and it does not confirm a scholarship or a seat.
      </Text>
      {basics.fields}
      <Card>
        <Checkbox checked={agree} onChange={setAgree}>
          {shareConsentText(u.name, !!basics.minor)}
        </Checkbox>
      </Card>
      {error ? <Notice tone="red" title={error} /> : null}
      <Button title="Send my application" icon="arrow-forward" onPress={() => void submit()} loading={busy} />
      <Text style={st.note}>No ID documents needed now.</Text>
    </View>
  );
}

function SentState({ me, university, justNow, interested }: { me: MeResponse; university: string; justNow: boolean; interested: boolean }) {
  const router = useRouter();
  const draft = ['DRAFT', 'CHANGES_REQUESTED'].includes(me.profile.status);
  return (
    <View style={{ gap: space.lg }}>
      <Notice tone="green" title={interested ? `${university} is interested` : justNow ? 'Application sent' : 'You have already applied'}>
        {interested
          ? draft
            ? 'Add your ID documents and one reference, so we can send your details.'
            : 'Our team will contact you with the next step.'
          : 'Our team will check it and message you on WhatsApp.'}
      </Notice>
      {interested && draft ? (
        <View style={{ gap: space.sm }}>
          <Button title="Add my documents" icon="arrow-forward" onPress={() => router.push('/profile/quick')} />
          <Button title="My applications" variant="secondary" onPress={() => router.push('/me')} />
        </View>
      ) : (
        <View style={{ gap: space.sm }}>
          <Button title="See my applications" icon="arrow-forward" onPress={() => router.push('/me')} />
          <Button title="Apply to another university" variant="secondary" onPress={() => router.replace('/scholarships')} />
        </View>
      )}
      {!interested && draft ? (
        <Text style={st.note}>
          If the university is interested, we will ask for your ID documents and one reference. You can add them any time from My profile.
        </Text>
      ) : null}
    </View>
  );
}

const st = StyleSheet.create({
  wrap: { padding: space.lg, gap: space.lg },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingBottom: space.md, borderBottomWidth: 2, borderBottomColor: colors.ink },
  logoBox: { width: 52, height: 52, borderRadius: radius.md, backgroundColor: colors.chalk, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  logo: { width: 42, height: 42 },
  place: { fontSize: 13, color: colors.slate500, marginTop: 2 },
  body: { fontSize: 15, lineHeight: 22, color: colors.slate700 },
  note: { fontSize: 13, lineHeight: 19, color: colors.slate500, textAlign: 'center' },
  progRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: colors.chalk, padding: space.lg, borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line, ...shadow },
  progName: { fontSize: 15.5, fontFamily: fonts.bold, color: colors.ink },
});
