import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { useCallback, useRef, type ComponentProps, type ReactNode } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useAuth } from '@/auth/auth-context';
import { date, daysUntil, money } from '@/lib/format';
import type { Application, Award, Envelope, MeResponse, Page } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { UniversityRequestList, type UniversityRequest } from '@/apply/university-apply';
import { Avatar } from '@/ui/avatar';
import { Badge, Button, EmptyState, ErrorState, Loader, Notice, Splits } from '@/ui/components';
import { Display, Eyebrow, Text } from '@/ui/text';
import { MemberBadge, MembershipPromo, inr, num, type MembershipView } from '@/membership/promo';
import { EliteBadge } from '@/membership/rewards-ui';
import { colors, fonts, shadow, space } from '@/ui/theme';

type IconName = ComponentProps<typeof Ionicons>['name'];

export default function MeScreen() {
  const { status } = useAuth();
  if (status === 'loading') return <Loader label="Checking your session" />;
  if (status === 'anonymous') return <LoggedOut />;
  return <Dashboard />;
}

// ------------------------------------------------------------------------------------------------- logged out
function LoggedOut() {
  const router = useRouter();
  const features: [IconName, string, string, [string, string]][] = [
    ['person-outline', 'Athlete profile', 'Details and documents in one place', ['#fde3e4', colors.brand700]],
    ['trophy-outline', 'Apply free', 'Scholarships at partner universities', ['#fdf0cf', '#8a5a00']],
    ['pulse-outline', 'Live tracking', 'From review to award', ['#e3f4e8', colors.accent700]],
    ['notifications-outline', 'Reminders', 'Renewals on WhatsApp', ['#e6ecf7', '#2b4a86']],
  ];
  return (
    <ScrollView contentContainerStyle={st.wrap}>
      <View style={st.hero}>
        <View style={st.heroIcon}>
          <Ionicons name="ribbon-outline" size={24} color={colors.brand600} />
        </View>
        <Text style={st.heroTitle}>Your scholarship, in your pocket.</Text>
        <Text style={st.heroSub}>Apply, sign, pay and renew from your phone. Free to apply.</Text>
      </View>

      <View style={st.featureGrid}>
        {features.map(([icon, title, sub, tint]) => (
          <View key={title} style={st.feature}>
            <View style={[st.featureIcon, { backgroundColor: tint[0] }]}>
              <Ionicons name={icon} size={20} color={tint[1]} />
            </View>
            <Text style={st.featureTitle}>{title}</Text>
            <Text style={st.featureSub}>{sub}</Text>
          </View>
        ))}
      </View>

      <View style={{ gap: space.md }}>
        <Button title="Log in with mobile number" icon="arrow-forward" onPress={() => router.push('/login')} />
        <Text style={st.outNote}>No password. We send a one-time code by WhatsApp or SMS. New here? The same button creates your account.</Text>
      </View>
    </ScrollView>
  );
}

// ------------------------------------------------------------------------------------------------- dashboard
const ACTIVE_AWARD = ['ACTIVE', 'RENEWAL_DUE', 'SUSPENDED', 'PENDING_SIGNATURE'];

function Dashboard() {
  const router = useRouter();
  const { user } = useAuth();
  const me = useApi<MeResponse>('/athletes/me');
  const apps = useApi<Page<Application>>('/applications/mine', { pageSize: 20 });
  const awards = useApi<Award[]>('/awards/mine');
  const envelopes = useApi<Envelope[]>('/esign/envelopes/mine');
  const ms = useApi<MembershipView>('/marketing/membership');

  const requests = useApi<{ items: UniversityRequest[] }>('/applications/mine/university-requests');

  const all = [me, apps, awards, envelopes, ms, requests];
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
      void ms.refresh();
      void requests.refresh();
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
  /** Both agreements are signed; only the admin fee is left before the scholarship starts. */
  const feeDue = award?.status === 'PENDING_SIGNATURE' && !!award.scholarshipSignedAt && !!award.agencySignedAt && award.agencyFeeStatus === 'PENDING';
  const items = apps.data?.items ?? [];
  const asked = requests.data?.items ?? [];
  const editing = p.status === 'DRAFT' || p.status === 'CHANGES_REQUESTED';

  const actions: { icon: IconName; title: string; sub: string; href: Href; tint: [string, string]; badge?: number }[] = [
    { icon: 'create-outline', title: 'Agreements', sub: pendingSign.length ? 'Waiting for you' : 'Signed copies', href: '/agreements', tint: ['#fde3e4', colors.brand700], badge: pendingSign.length },
    { icon: 'document-text-outline', title: 'Documents', sub: 'Uploads and invoices', href: '/profile/documents', tint: ['#e6ecf7', '#2b4a86'] },
    { icon: 'card-outline', title: 'Payments', sub: 'Receipts and history', href: '/payments', tint: ['#e3f4e8', colors.accent700] },
    award
      ? { icon: 'refresh', title: 'Renewals', sub: next ? `Year ${next.yearNumber} · ${date(next.dueDate)}` : 'All renewed', href: '/renewals', tint: ['#fdf0cf', '#8a5a00'] }
      : { icon: 'trophy-outline', title: 'Scholarships', sub: 'Find one to apply', href: '/scholarships', tint: ['#fdf0cf', '#8a5a00'] },
  ];

  return (
    <ScrollView contentContainerStyle={st.wrap} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refreshAll} tintColor={colors.brand600} />}>
      {/* Welcome card: photo, name, athlete ID, profile status; taps through to the profile. */}
      <Pressable onPress={() => router.push('/profile')} style={({ pressed }) => [st.hero, pressed && { opacity: 0.95 }]} accessibilityRole="button" accessibilityLabel="Open your athlete profile">
        <View style={st.welcomeRow}>
          <Avatar size={60} ring={colors.paper} photoId={p.profilePhotoDocumentId} names={[p.firstName, p.lastName]} />
          <View style={{ flex: 1 }}>
            <Eyebrow color={colors.brand600}>Welcome back</Eyebrow>
            <Text style={st.welcomeName} numberOfLines={2}>
              {name}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.slate400} />
        </View>
        <View style={st.idRow}>
          <View style={st.idTag}>
            <Eyebrow color={colors.slate500} style={{ fontSize: 9.5 }}>
              Athlete ID
            </Eyebrow>
            <Text style={st.idNo}>{p.athleteCode ?? '—'}</Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            {ms.data?.member ? <MemberBadge /> : null}
            {ms.data?.elite ? <EliteBadge /> : null}
            <Badge status={p.status} />
          </View>
        </View>
        {editing ? (
          <View style={st.heroProgress}>
            <View style={st.track}>
              <View style={[st.fill, { width: `${c.progress.percent}%` }]} />
            </View>
            <Text style={st.heroProgressText}>{c.progress.percent}%</Text>
          </View>
        ) : null}
      </Pressable>

      {/* At a glance */}
      <View style={st.stats}>
        <Stat value={items.length + asked.filter((r) => r.status !== 'CONVERTED').length} label={items.length + asked.filter((r) => r.status !== 'CONVERTED').length === 1 ? 'Application' : 'Applications'} icon="paper-plane-outline" tint={['#fde3e4', colors.brand700]} />
        <Stat value={awards.data?.length ?? 0} label="Awarded" icon="ribbon-outline" tint={['#e3f4e8', colors.accent700]} />
        <Stat value={pendingSign.length} label="To sign" icon="create-outline" tint={['#fdf0cf', '#8a5a00']} />
      </View>

      {p.status === 'DRAFT' ? (
        <Notice tone="amber" title={c.apply.ready ? 'Finish your profile' : 'Choose a university and apply'} action={<Button title={c.apply.ready ? 'Add my documents' : 'Find a university'} variant="secondary" icon="arrow-forward" onPress={() => router.push(c.apply.ready ? '/profile' : '/scholarships')} />}>
          {c.apply.ready ? 'Our team checks your ID documents and a reference before a university gets your details.' : 'One short form and it is sent. ID documents come later.'}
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

      <MembershipPromo m={ms.data} />

      {award ? (
        <Section eyebrow={award.awardNo} title="Your scholarship">
          <View style={st.scoreboard}>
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
                  {next ? date(next.dueDate) : feeDue ? 'Fee due' : award.status === 'PENDING_SIGNATURE' ? 'Sign now' : 'All done'}
                </Display>
                <Eyebrow color={colors.onInkMuted} style={st.sbLabel}>
                  {next ? `Year ${next.yearNumber} renewal` : feeDue ? `Pay by ${date(award.agreementsDeadline)}` : award.status === 'PENDING_SIGNATURE' ? `By ${date(award.agreementsDeadline)}` : 'Renewals'}
                </Eyebrow>
              </View>
            </View>
            <View style={st.sbYears}>
              <Splits total={award.durationYears} done={award.progress?.yearsRenewed ?? 0} />
              <View style={{ marginTop: space.sm }}>
                <Badge status={award.status} label={feeDue ? 'Fee due' : undefined} />
              </View>
            </View>
          </View>
        </Section>
      ) : null}

      <Section eyebrow="Shortcuts" title="Quick actions">
        <View style={st.grid}>
          {actions.map((a) => (
            <Pressable key={a.title} onPress={() => router.push(a.href)} style={({ pressed }) => [st.action, pressed && { opacity: 0.85 }]} accessibilityRole="button" accessibilityLabel={a.title}>
              <View style={[st.actionIcon, { backgroundColor: a.tint[0] }]}>
                <Ionicons name={a.icon} size={20} color={a.tint[1]} />
                {a.badge ? (
                  <View style={st.badge}>
                    <Text style={st.badgeText}>{a.badge}</Text>
                  </View>
                ) : null}
              </View>
              <Text style={st.actionTitle}>{a.title}</Text>
              <Text style={st.actionSub} numberOfLines={1}>
                {a.sub}
              </Text>
            </Pressable>
          ))}
        </View>
      </Section>

      <Section eyebrow={items.length ? `${items.length} in total` : 'Track every step'} title="Your applications">
        {apps.loading && !apps.data ? (
          <Loader />
        ) : apps.error && !apps.data ? (
          <Notice tone="red" title={apps.error.message} />
        ) : items.length === 0 && asked.length > 0 ? null : items.length === 0 ? (
          <EmptyState
            title="No applications yet"
            body="Pick a university or a scholarship and apply. It is free."
            action={<Button title="Find scholarships" variant="secondary" icon="arrow-forward" onPress={() => router.push('/scholarships')} />}
          />
        ) : (
          <View style={{ gap: space.sm }}>
            {items.map((a) => (
              <Pressable
                key={a.id}
                onPress={() => router.push({ pathname: '/application/[id]', params: { id: a.id } })}
                style={({ pressed }) => [st.app, pressed && { opacity: 0.85 }]}
                accessibilityRole="button"
                accessibilityLabel={`${a.programName}, ${a.status}`}
              >
                <View style={st.appIcon}>
                  <Ionicons name="school-outline" size={20} color={colors.brand600} />
                </View>
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={st.appName} numberOfLines={2}>
                    {a.programName}
                  </Text>
                  <Text style={st.muted} numberOfLines={1}>
                    {a.universityName}
                  </Text>
                  <View style={st.appFoot}>
                    <Badge status={a.status} />
                    <Text style={st.small}>{a.submittedAt ? `Submitted ${date(a.submittedAt)}` : `Started ${date(a.createdAt)}`}</Text>
                  </View>
                  {a.rejectionReason && ['REJECTED', 'UNIVERSITY_REJECTED'].includes(a.status) ? <Text style={st.reason}>{a.rejectionReason}</Text> : null}
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.slate400} />
              </Pressable>
            ))}
          </View>
        )}
        <UniversityRequestList items={asked} needsDocuments={editing} onChange={() => void requests.refresh()} />
      </Section>

    </ScrollView>
  );
}

function Section({ eyebrow, title, children }: { eyebrow: string; title: string; children: ReactNode }) {
  return (
    <View>
      <Eyebrow color={colors.brand600}>{eyebrow}</Eyebrow>
      <Text style={{ fontSize: 21, lineHeight: 26, fontFamily: fonts.extrabold, color: colors.ink, letterSpacing: -0.5, marginTop: 4 }}>{title}</Text>
      <View style={st.rule} />
      {children}
    </View>
  );
}

function Stat({ value, label, icon, tint }: { value: number; label: string; icon: IconName; tint: [string, string] }) {
  return (
    <View style={[st.stat, { backgroundColor: tint[0] }]}>
      <Ionicons name={icon} size={16} color={tint[1]} />
      <Text style={{ fontSize: 21, lineHeight: 26, fontFamily: fonts.extrabold, color: colors.ink, letterSpacing: -0.5, marginTop: 6 }}>{value}</Text>
      <Text style={[st.statLabel, { color: tint[1] }]}>{label}</Text>
    </View>
  );
}

const st = StyleSheet.create({
  wrap: { padding: space.lg, paddingTop: space.sm, gap: space.xl, paddingBottom: space.xxl },

  hero: { borderRadius: 18, overflow: 'hidden', padding: space.lg, backgroundColor: colors.chalk, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  heroTitle: { fontSize: 30, lineHeight: 35, fontFamily: fonts.extrabold, color: colors.ink, letterSpacing: -0.8, marginTop: space.lg },
  welcomeName: { fontSize: 24, lineHeight: 29, fontFamily: fonts.extrabold, color: colors.ink, letterSpacing: -0.6, marginTop: 2 },
  heroIcon: { width: 48, height: 48, borderRadius: 14, backgroundColor: colors.brand50, alignItems: 'center', justifyContent: 'center' },
  heroSub: { fontSize: 14.5, lineHeight: 21, color: colors.slate600, marginTop: space.sm },
  featureGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  feature: { width: '48.5%', backgroundColor: colors.chalk, borderRadius: 16, padding: space.md, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line, ...shadow },
  featureIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  featureTitle: { fontSize: 14.5, fontFamily: fonts.extrabold, color: colors.ink, marginTop: space.sm },
  featureSub: { fontSize: 12.5, color: colors.slate500, marginTop: 2, lineHeight: 17 },
  outNote: { fontSize: 13, color: colors.slate500, lineHeight: 19, textAlign: 'center' },

  welcomeRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  idRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginTop: space.lg },
  idTag: { flexDirection: 'row', alignItems: 'center', gap: space.sm, backgroundColor: colors.paper, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  idNo: { color: colors.ink, fontSize: 14, fontFamily: fonts.extrabold, letterSpacing: 0.5 },
  heroProgress: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginTop: space.lg, backgroundColor: colors.paper, borderRadius: 12, padding: space.md },
  track: { flex: 1, height: 8, borderRadius: 4, backgroundColor: colors.slate100, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4, backgroundColor: colors.accent600 },
  heroProgressText: { fontSize: 12.5, fontFamily: fonts.bold, color: colors.ink },

  stats: { flexDirection: 'row', gap: space.sm, marginTop: -space.sm },
  stat: { flex: 1, borderRadius: 16, padding: space.md },
  statLabel: { fontSize: 11.5, fontFamily: fonts.bold, marginTop: 2 },

  rule: { height: space.md },

  scoreboard: { borderRadius: 18, overflow: 'hidden', backgroundColor: colors.ink },
  sbBody: { padding: space.lg },
  sbUni: { color: colors.chalk, fontSize: 17, fontFamily: fonts.extrabold },
  sbProg: { color: colors.onInkMuted, fontSize: 14, marginTop: 2 },
  sbSub: { color: colors.onInkMuted, fontSize: 13, marginTop: 6 },
  sbRow: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: 'rgba(243,239,230,0.1)' },
  sbCell: { flex: 1, padding: space.lg },
  sbRule: { borderRightWidth: 1, borderRightColor: 'rgba(243,239,230,0.1)' },
  sbLabel: { fontSize: 9.5, marginTop: 6 },
  sbYears: { paddingHorizontal: space.lg, paddingBottom: space.lg },

  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  action: { width: '48.5%', backgroundColor: colors.chalk, borderRadius: 16, padding: space.md, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line, ...shadow },
  actionIcon: { width: 42, height: 42, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: -5, right: -5, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: colors.brand600, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4, borderWidth: 2, borderColor: colors.chalk },
  badgeText: { fontSize: 10, fontFamily: fonts.extrabold, color: colors.chalk },
  actionTitle: { fontSize: 14.5, fontFamily: fonts.extrabold, color: colors.ink, marginTop: space.sm },
  actionSub: { fontSize: 12, color: colors.slate500, marginTop: 2 },

  app: { flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: colors.chalk, borderRadius: 16, padding: space.md, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line, ...shadow },
  appIcon: { width: 44, height: 44, borderRadius: 14, backgroundColor: colors.brand50, alignItems: 'center', justifyContent: 'center', alignSelf: 'flex-start' },
  appName: { fontSize: 15.5, fontFamily: fonts.extrabold, color: colors.ink },
  appFoot: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginTop: 6, flexWrap: 'wrap' },
  reason: { fontSize: 13, color: colors.brand700, marginTop: space.xs },
  muted: { color: colors.slate500, fontSize: 13.5 },
  small: { color: colors.slate500, fontSize: 12.5 },

});
