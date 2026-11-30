import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useAuth } from '@/auth/auth-context';
import { ATHLETE_PORTAL_URL } from '@/lib/config';
import { date, daysUntil, money } from '@/lib/format';
import { requestAccountDeletion } from '@/lib/links';
import type { Application, Award, Envelope, MeResponse, Page } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { Avatar } from '@/ui/avatar';
import { Badge, Button, EmptyState, ErrorState, Loader, Notice, Splits } from '@/ui/components';
import { Display, Eyebrow, Text } from '@/ui/text';
import { colors, fonts, shadow, space } from '@/ui/theme';
import { useToast } from '@/ui/toast';

type IconName = ComponentProps<typeof Ionicons>['name'];
const openPortal = (path = '') => WebBrowser.openBrowserAsync(`${ATHLETE_PORTAL_URL}${path}`);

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
        <LinearGradient colors={[colors.ink, '#2a1416', colors.brand700]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
        <View style={st.heroIcon}>
          <Ionicons name="ribbon" size={26} color={colors.ink} />
        </View>
        <Display size={36} color={colors.chalk} style={{ marginTop: space.lg }}>
          Your scholarship, in your pocket.
        </Display>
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
        <LinearGradient colors={[colors.ink, '#2a1416', colors.brand700]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
        <View style={st.welcomeRow}>
          <Avatar size={60} ring={colors.chalk} photoId={p.profilePhotoDocumentId} names={[p.firstName, p.lastName]} />
          <View style={{ flex: 1 }}>
            <Eyebrow color={colors.gold}>Welcome back</Eyebrow>
            <Display size={28} color={colors.chalk} numberOfLines={2} adjustsFontSizeToFit style={{ marginTop: 2 }}>
              {name}
            </Display>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.onInkMuted} />
        </View>
        <View style={st.idRow}>
          <View style={st.idTag}>
            <Eyebrow color={colors.onInkMuted} style={{ fontSize: 9.5 }}>
              Athlete ID
            </Eyebrow>
            <Text style={st.idNo}>{p.athleteCode ?? '—'}</Text>
          </View>
          <Badge status={p.status} />
        </View>
        {editing ? (
          <View style={st.heroProgress}>
            <View style={st.track}>
              <View style={[st.fill, { width: `${(stepsDone / 4) * 100}%` }]} />
            </View>
            <Text style={st.heroProgressText}>{stepsDone}/4 steps</Text>
          </View>
        ) : null}
      </Pressable>

      {/* At a glance */}
      <View style={st.stats}>
        <Stat value={items.length} label={items.length === 1 ? 'Application' : 'Applications'} icon="paper-plane-outline" tint={['#fde3e4', colors.brand700]} />
        <Stat value={awards.data?.length ?? 0} label="Awarded" icon="ribbon-outline" tint={['#e3f4e8', colors.accent700]} />
        <Stat value={pendingSign.length} label="To sign" icon="create-outline" tint={['#fdf0cf', '#8a5a00']} />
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
        <Section eyebrow={award.awardNo} title="Your scholarship">
          <View style={st.scoreboard}>
            <LinearGradient colors={['#1b1a18', colors.ink]} style={StyleSheet.absoluteFill} />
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
        ) : items.length === 0 ? (
          <EmptyState
            title="No applications yet"
            body={p.status === 'SUBMITTED' || p.status === 'VERIFIED' ? 'Your profile is ready. Pick a scholarship and apply, it is free.' : 'Finish your profile, then apply to scholarships for free.'}
            action={<Button title="Browse scholarships" variant="secondary" icon="arrow-forward" onPress={() => router.push('/scholarships')} />}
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
      </Section>

      <Section eyebrow="Settings" title="Account">
        <View style={st.list}>
          <InfoRow icon="call-outline" label="Mobile" value={user?.phone ?? p.phone} />
          {p.email ? <InfoRow icon="mail-outline" label="Email" value={p.email} /> : null}
          {p.sports?.primarySport ? <InfoRow icon="medal-outline" label="Sport" value={p.sports.primarySport} /> : null}
        </View>
        <View style={[st.list, { marginTop: space.md }]}>
          <LinkRow icon="chatbubbles-outline" title="Contact support" onPress={() => router.push('/contact')} />
          <LinkRow icon="open-outline" title="Open the athlete portal" sub="The same account on the web" onPress={() => openPortal()} />
          <LinkRow
            icon="log-out-outline"
            title={signingOut ? 'Logging out…' : 'Log out'}
            danger
            onPress={async () => {
              if (signingOut) return;
              setSigningOut(true);
              await signOut();
              toast('You are logged out', 'info');
            }}
          />
        </View>
        <View style={{ marginTop: space.sm }}>
          <Button title="Request account deletion" variant="ghost" onPress={() => requestAccountDeletion({ phone: user?.phone ?? p.phone, athleteCode: p.athleteCode, signedIn: true })} />
        </View>
      </Section>
    </ScrollView>
  );
}

function Section({ eyebrow, title, children }: { eyebrow: string; title: string; children: ReactNode }) {
  return (
    <View>
      <Eyebrow color={colors.brand600}>{eyebrow}</Eyebrow>
      <Display size={26} style={{ marginTop: 4 }}>
        {title}
      </Display>
      <View style={st.rule} />
      {children}
    </View>
  );
}

function Stat({ value, label, icon, tint }: { value: number; label: string; icon: IconName; tint: [string, string] }) {
  return (
    <View style={[st.stat, { backgroundColor: tint[0] }]}>
      <Ionicons name={icon} size={16} color={tint[1]} />
      <Display size={28} style={{ marginTop: 6 }}>
        {value}
      </Display>
      <Text style={[st.statLabel, { color: tint[1] }]}>{label}</Text>
    </View>
  );
}

function InfoRow({ icon, label, value }: { icon: IconName; label: string; value: string }) {
  return (
    <View style={st.row}>
      <Ionicons name={icon} size={18} color={colors.slate500} />
      <Text style={st.rowLabel}>{label}</Text>
      <Text style={st.rowValue} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

function LinkRow({ icon, title, sub, onPress, danger }: { icon: IconName; title: string; sub?: string; onPress: () => void; danger?: boolean }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [st.row, pressed && { backgroundColor: colors.slate50 }]} accessibilityRole="button" accessibilityLabel={title}>
      <Ionicons name={icon} size={18} color={danger ? colors.brand600 : colors.slate500} />
      <View style={{ flex: 1 }}>
        <Text style={[st.linkTitle, danger && { color: colors.brand600 }]}>{title}</Text>
        {sub ? <Text style={st.small}>{sub}</Text> : null}
      </View>
      <Ionicons name="chevron-forward" size={16} color={colors.slate400} />
    </Pressable>
  );
}

const st = StyleSheet.create({
  wrap: { padding: space.lg, paddingTop: space.sm, gap: space.xl, paddingBottom: space.xxl },

  hero: { borderRadius: 24, overflow: 'hidden', padding: space.lg },
  heroIcon: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.gold, alignItems: 'center', justifyContent: 'center' },
  heroSub: { fontSize: 14.5, lineHeight: 21, color: 'rgba(255,253,248,0.85)', marginTop: space.sm },
  featureGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  feature: { width: '48.5%', backgroundColor: colors.chalk, borderRadius: 16, padding: space.md, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line, ...shadow },
  featureIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  featureTitle: { fontSize: 14.5, fontFamily: fonts.extrabold, color: colors.ink, marginTop: space.sm },
  featureSub: { fontSize: 12.5, color: colors.slate500, marginTop: 2, lineHeight: 17 },
  outNote: { fontSize: 13, color: colors.slate500, lineHeight: 19, textAlign: 'center' },

  welcomeRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  idRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginTop: space.lg },
  idTag: { flexDirection: 'row', alignItems: 'center', gap: space.sm, backgroundColor: 'rgba(255,253,248,0.12)', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  idNo: { color: colors.chalk, fontSize: 14, fontFamily: fonts.extrabold, letterSpacing: 0.5 },
  heroProgress: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginTop: space.lg, backgroundColor: 'rgba(255,253,248,0.1)', borderRadius: 12, padding: space.md },
  track: { flex: 1, height: 8, borderRadius: 4, backgroundColor: 'rgba(255,253,248,0.18)', overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4, backgroundColor: colors.accent300 },
  heroProgressText: { fontSize: 12.5, fontFamily: fonts.bold, color: colors.gold },

  stats: { flexDirection: 'row', gap: space.sm, marginTop: -space.sm },
  stat: { flex: 1, borderRadius: 16, padding: space.md },
  statLabel: { fontSize: 11.5, fontFamily: fonts.bold, marginTop: 2 },

  rule: { width: 32, height: 4, borderRadius: 2, backgroundColor: colors.brand600, marginTop: space.sm, marginBottom: space.lg },

  scoreboard: { borderRadius: 20, overflow: 'hidden', ...shadow },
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

  list: { backgroundColor: colors.chalk, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  rowLabel: { fontSize: 14, color: colors.slate500, width: 64 },
  rowValue: { flex: 1, fontSize: 14, fontFamily: fonts.semibold, color: colors.ink, textAlign: 'right' },
  linkTitle: { fontSize: 15, fontFamily: fonts.bold, color: colors.ink },
});
