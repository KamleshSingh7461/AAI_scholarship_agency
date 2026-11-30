import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useRef, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useAuth } from '@/auth/auth-context';
import { ATHLETE_PORTAL_URL } from '@/lib/config';
import { date, daysUntil, money } from '@/lib/format';
import { requestAccountDeletion } from '@/lib/links';
import type { Application, Award, Envelope, MeResponse, Page } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { Badge, Button, Card, EmptyState, ErrorState, Loader, NavRow, Notice, Row, Splits } from '@/ui/components';
import { Display, Eyebrow, Text } from '@/ui/text';
import { colors, radius, shadow, space } from '@/ui/theme';
import { useToast } from '@/ui/toast';

const openPortal = (path = '') => WebBrowser.openBrowserAsync(`${ATHLETE_PORTAL_URL}${path}`);

export default function MeScreen() {
  const { status } = useAuth();
  if (status === 'loading') return <Loader label="Checking your session" />;
  if (status === 'anonymous') return <LoggedOut />;
  return <Dashboard />;
}

function LoggedOut() {
  const router = useRouter();
  return (
    <ScrollView contentContainerStyle={st.outWrap}>
      <Eyebrow color={colors.brand600}>Athletes</Eyebrow>
      <Display size={42} style={{ marginTop: space.sm }}>
        Your scholarship, in your pocket.
      </Display>
      <View style={st.outList}>
        {[
          ['person-outline', 'Build your athlete profile and upload documents'],
          ['trophy-outline', 'Apply to scholarships at partner universities, free'],
          ['pulse-outline', 'Follow every application from review to award'],
          ['notifications-outline', 'Renewal reminders on WhatsApp'],
        ].map(([icon, text]) => (
          <View key={text} style={st.outItem}>
            <Ionicons name={icon as 'person-outline'} size={22} color={colors.brand600} />
            <Text style={st.outText}>{text}</Text>
          </View>
        ))}
      </View>
      <Button title="Log in with mobile number" icon="arrow-forward" onPress={() => router.push('/login')} />
      <Text style={st.outNote}>No password. We send a one-time code by WhatsApp or SMS. New here? The same button creates your account.</Text>
    </ScrollView>
  );
}

const ACTIVE_AWARD = ['ACTIVE', 'RENEWAL_DUE', 'SUSPENDED', 'PENDING_SIGNATURE'];

function Dashboard() {
  const router = useRouter();
  const toast = useToast();
  const { user, signOut } = useAuth();
  const me = useApi<MeResponse>('/athletes/me');
  const apps = useApi<Page<Application>>('/applications/mine', { pageSize: 20 });
  const awards = useApi<Award[]>('/awards/mine');
  const envelopes = useApi<Envelope[]>('/esign/envelopes/mine');
  const [signingOut, setSigningOut] = useState(false);

  const all = [me, apps, awards, envelopes];
  const refreshing = all.some((q) => q.refreshing);
  const refreshAll = () => all.forEach((q) => void q.refresh());
  // Coming back from the profile or application screens: show the new status and to-dos.
  const first = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (first.current) {
        first.current = false;
        return;
      }
      void me.refresh();
      void apps.refresh();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []),
  );

  if (!me.data && me.loading) return <Loader label="Loading your profile" />;
  if (!me.data) return <ErrorState message={me.error?.message ?? 'Could not load your profile.'} onRetry={() => all.forEach((q) => void q.reload())} />;

  const p = me.data.profile;
  const c = me.data.completeness;
  const name = [p.firstName, p.lastName].filter(Boolean).join(' ') || user?.fullName || 'Athlete';
  const award = awards.data?.find((a) => ACTIVE_AWARD.includes(a.status)) ?? awards.data?.[0];
  const pendingSign = envelopes.data?.filter((e) => e.status === 'SENT' || e.status === 'VIEWED') ?? [];
  const next = award?.progress?.nextRenewal;
  const items = apps.data?.items ?? [];
  const stepsDone = Object.values(c.steps).filter(Boolean).length;

  return (
    <ScrollView contentContainerStyle={st.wrap} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refreshAll} tintColor={colors.brand600} />}>
      <View style={st.header}>
        <Eyebrow color={colors.brand600}>Welcome back</Eyebrow>
        <Display size={44} style={{ marginTop: space.sm }} numberOfLines={2} adjustsFontSizeToFit>
          {name}
        </Display>
        <View style={st.idRow}>
          <View style={st.bibTag}>
            <Eyebrow color={colors.chalk} style={{ fontSize: 10 }}>
              Athlete ID
            </Eyebrow>
            <Text style={st.bibNo}>{p.athleteCode ?? '—'}</Text>
          </View>
          <Badge status={p.status} />
        </View>
      </View>

      {p.status === 'DRAFT' ? (
        <Notice tone="amber" title="Complete your athlete profile" action={<Button title="Continue your profile" variant="secondary" icon="arrow-forward" onPress={() => router.push('/profile')} />}>
          {`You need to finish the 4-step profile before you can apply. ${c.missing.length} item${c.missing.length === 1 ? '' : 's'} left.`}
        </Notice>
      ) : null}
      {p.status === 'CHANGES_REQUESTED' ? (
        <Notice tone="amber" title="Our team asked for changes to your profile" action={<Button title="Update profile" variant="secondary" onPress={() => router.push('/profile')} />}>
          {p.reviewRemarks ?? ''}
        </Notice>
      ) : null}
      {pendingSign.length > 0 ? (
        <Notice
          tone="red"
          title={`${pendingSign.length} agreement${pendingSign.length > 1 ? 's' : ''} waiting for your signature`}
          action={<Button title="Review and sign" variant="secondary" icon="arrow-forward" onPress={() => router.push('/agreements')} />}
        >
          Your scholarship only starts (or continues) once you sign.
        </Notice>
      ) : null}
      {next && ['DUE', 'OVERDUE', 'SUSPENDED'].includes(next.status) ? (
        <Notice
          tone={next.status === 'DUE' ? 'amber' : 'red'}
          title={`Your Year ${next.yearNumber} renewal is ${next.status === 'DUE' ? `due in ${daysUntil(next.dueDate)} days` : 'overdue'}`}
          action={<Button title="Renew now" variant="secondary" icon="arrow-forward" onPress={() => router.push('/renewals')} />}
        />
      ) : null}

      {award ? (
        <View style={st.scoreboard}>
          <View style={st.sbHead}>
            <Eyebrow color={colors.onInkMuted} style={{ fontSize: 10 }}>
              Your scholarship
            </Eyebrow>
            <Eyebrow color={colors.onInkMuted} style={{ fontSize: 10 }}>
              {award.awardNo}
            </Eyebrow>
          </View>
          <View style={st.sbBody}>
            <Text style={st.sbUni}>{award.universityName}</Text>
            <Text style={st.sbProg}>
              {award.programName}
              {award.sport ? ` · ${award.sport}` : ''}
            </Text>
            <Display size={46} color={colors.accent300} style={{ marginTop: space.lg }}>
              {money(award.totalValue, award.currency)}
            </Display>
            <Text style={st.sbSub}>
              Total value · {money(award.annualValue, award.currency)} a year for {award.durationYears} years
            </Text>
          </View>
          <View style={st.sbRow}>
            <View style={[st.sbCell, st.sbRule]}>
              <Display size={30} color={colors.chalk}>
                {`${award.progress?.yearsCompleted ?? 0}/${award.durationYears}`}
              </Display>
              <Eyebrow color={colors.onInkMuted} style={st.sbLabel}>
                Years completed
              </Eyebrow>
            </View>
            <View style={st.sbCell}>
              <Display size={24} color={next && next.status !== 'UPCOMING' ? colors.gold : colors.chalk}>
                {next ? date(next.dueDate) : award.status === 'PENDING_SIGNATURE' ? 'Sign now' : 'All done'}
              </Display>
              <Eyebrow color={colors.onInkMuted} style={st.sbLabel}>
                {next ? `Year ${next.yearNumber} renewal` : award.status === 'PENDING_SIGNATURE' ? `By ${date(award.agreementsDeadline)}` : 'Renewals'}
              </Eyebrow>
            </View>
          </View>
          <View style={st.sbYears}>
            <Splits total={award.durationYears} done={award.progress?.yearsRenewed ?? 0} />
            <View style={{ marginTop: space.sm }}>
              <Badge status={award.status} />
            </View>
          </View>
        </View>
      ) : null}

      <Card style={{ padding: 0 }}>
        <View style={{ padding: space.lg, paddingBottom: space.sm }}>
          <Eyebrow color={colors.slate600}>Profile and documents</Eyebrow>
          {p.status === 'DRAFT' || p.status === 'CHANGES_REQUESTED' ? (
            <View style={{ marginTop: space.md, gap: 6 }}>
              <Splits total={4} done={stepsDone} current={stepsDone < 4 ? stepsDone : undefined} />
              <Eyebrow>{stepsDone} of 4 steps done</Eyebrow>
            </View>
          ) : null}
        </View>
        <NavRow first icon="person-outline" title="Athlete profile" sub={p.status === 'DRAFT' ? `${c.missing.length} item${c.missing.length === 1 ? '' : 's'} left` : 'Personal, academic and sports details'} onPress={() => router.push('/profile')} />
        <NavRow icon="create-outline" title="Agreements" sub={pendingSign.length ? `${pendingSign.length} waiting for your signature` : 'Signed copies and anything to sign'} onPress={() => router.push('/agreements')} />
        <NavRow icon="document-text-outline" title="Documents" sub="Uploads, signed agreements, tax invoices" onPress={() => router.push('/profile/documents')} />
        <NavRow icon="card-outline" title="Payments" sub="Receipts and payment history" onPress={() => router.push('/payments')} />
        {award ? <NavRow icon="refresh" title="Yearly renewals" sub={next ? `Year ${next.yearNumber} · ${date(next.dueDate)}` : 'All years renewed'} onPress={() => router.push('/renewals')} /> : null}
      </Card>

      <View style={{ gap: space.md }}>
        <View style={st.sectionHead}>
          <Display size={28}>Your applications</Display>
          {items.length ? <Eyebrow>{items.length}</Eyebrow> : null}
        </View>
        {apps.loading && !apps.data ? (
          <Loader />
        ) : apps.error && !apps.data ? (
          <Notice tone="red" title={apps.error.message} />
        ) : items.length === 0 ? (
          <EmptyState
            title="No applications yet"
            body={p.status === 'SUBMITTED' || p.status === 'VERIFIED' ? 'Your profile is ready. Pick a scholarship and apply, it is free.' : 'Finish your profile, then apply to scholarships for free.'}
            action={<Button title="Browse scholarships" variant="secondary" icon="arrow-forward" onPress={() => router.push('/scholarships')} />}
          />
        ) : (
          items.map((a) => (
            <Pressable
              key={a.id}
              onPress={() => router.push({ pathname: '/application/[id]', params: { id: a.id } })}
              style={({ pressed }) => [st.app, pressed && { opacity: 0.85 }]}
              accessibilityRole="button"
              accessibilityLabel={`${a.programName}, ${a.status}`}
            >
              <View style={{ flex: 1, gap: 4 }}>
                <Eyebrow style={{ fontSize: 10 }}>{a.applicationNo}</Eyebrow>
                <Text style={st.appName} numberOfLines={2}>
                  {a.programName}
                </Text>
                <Text style={st.muted}>{a.universityName}</Text>
                <View style={st.appFoot}>
                  <Badge status={a.status} />
                  <Text style={st.small}>{a.submittedAt ? `Submitted ${date(a.submittedAt)}` : `Started ${date(a.createdAt)}`}</Text>
                </View>
                {a.rejectionReason && ['REJECTED', 'UNIVERSITY_REJECTED'].includes(a.status) ? <Text style={st.reason}>{a.rejectionReason}</Text> : null}
              </View>
              <Ionicons name="chevron-forward" size={20} color={colors.slate400} />
            </Pressable>
          ))
        )}
      </View>

      <Card title="Account">
        <Row label="Mobile" value={user?.phone ?? p.phone} />
        {p.email ? <Row label="Email" value={p.email} /> : null}
        {p.sports?.primarySport ? <Row label="Sport" value={p.sports.primarySport} last /> : null}
      </Card>
      <View style={st.links}>
        <NavRow first icon="chatbubbles-outline" title="Contact support" onPress={() => router.push('/contact')} />
        <NavRow icon="open-outline" title="Open the athlete portal" sub="The same account on the web" onPress={() => openPortal()} />
        <NavRow
          icon="log-out-outline"
          title={signingOut ? 'Logging out…' : 'Log out'}
          onPress={async () => {
            if (signingOut) return;
            setSigningOut(true);
            await signOut();
            toast('You are logged out', 'info');
          }}
        />
      </View>
      <Button title="Request account deletion" variant="ghost" onPress={() => requestAccountDeletion({ phone: user?.phone ?? p.phone, athleteCode: p.athleteCode, signedIn: true })} />
    </ScrollView>
  );
}

const st = StyleSheet.create({
  wrap: { padding: space.lg, gap: space.xl, paddingBottom: space.xxl },
  outWrap: { padding: space.xl, gap: space.xl, flexGrow: 1, justifyContent: 'center' },
  outList: { gap: space.lg, borderTopWidth: 2, borderTopColor: colors.ink, paddingTop: space.lg },
  outItem: { flexDirection: 'row', gap: space.md, alignItems: 'center' },
  outText: { flex: 1, fontSize: 15.5, color: colors.ink, lineHeight: 21 },
  outNote: { fontSize: 13, color: colors.slate500, lineHeight: 19, textAlign: 'center' },
  header: { borderBottomWidth: 2, borderBottomColor: colors.ink, paddingBottom: space.lg },
  idRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginTop: space.md },
  bibTag: { flexDirection: 'row', alignItems: 'center', gap: space.sm, backgroundColor: colors.ink, borderRadius: radius.xs, paddingHorizontal: 10, paddingVertical: 6 },
  bibNo: { color: colors.chalk, fontSize: 14, fontWeight: '800', letterSpacing: 0.5 },
  muted: { color: colors.slate500, fontSize: 14 },
  small: { color: colors.slate500, fontSize: 12.5 },
  scoreboard: { backgroundColor: colors.ink, borderRadius: radius.md, overflow: 'hidden', ...shadow },
  sbHead: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: space.lg, paddingVertical: space.md, borderBottomWidth: 1, borderBottomColor: 'rgba(243,239,230,0.1)' },
  sbBody: { padding: space.lg },
  sbUni: { color: colors.chalk, fontSize: 17, fontWeight: '800' },
  sbProg: { color: colors.onInkMuted, fontSize: 14, marginTop: 2 },
  sbSub: { color: colors.onInkMuted, fontSize: 13, marginTop: 6 },
  sbRow: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: 'rgba(243,239,230,0.1)' },
  sbCell: { flex: 1, padding: space.lg },
  sbRule: { borderRightWidth: 1, borderRightColor: 'rgba(243,239,230,0.1)' },
  sbLabel: { fontSize: 9.5, marginTop: 6 },
  sbYears: { paddingHorizontal: space.lg, paddingBottom: space.lg },
  sectionHead: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', borderBottomWidth: 2, borderBottomColor: colors.ink, paddingBottom: space.sm },
  app: { flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: colors.chalk, borderRadius: radius.lg, padding: space.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line, ...shadow },
  appName: { fontSize: 16, fontWeight: '800', color: colors.ink },
  appFoot: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginTop: 6, flexWrap: 'wrap' },
  reason: { fontSize: 13, color: colors.brand700, marginTop: space.xs },
  links: { backgroundColor: colors.chalk, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line, overflow: 'hidden', ...shadow },
});
