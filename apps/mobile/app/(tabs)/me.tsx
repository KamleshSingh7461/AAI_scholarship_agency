import { Link, useFocusEffect, useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useRef, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useAuth } from '@/auth/auth-context';
import { ATHLETE_PORTAL_URL } from '@/lib/config';
import { requestAccountDeletion } from '@/lib/links';
import { date, daysUntil, money } from '@/lib/format';
import type { Application, Award, Envelope, MeResponse, Page } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { Badge, Button, Card, ErrorState, Loader, Notice, Row } from '@/ui/components';
import { colors, space } from '@/ui/theme';

const openPortal = (path = '') => WebBrowser.openBrowserAsync(`${ATHLETE_PORTAL_URL}${path}`);

export default function MeScreen() {
  const { status } = useAuth();
  if (status === 'loading') return <Loader label="Checking your session…" />;
  if (status === 'anonymous') return <LoggedOut />;
  return <Dashboard />;
}

function LoggedOut() {
  return (
    <View style={st.out}>
      <Text style={st.outTitle}>Your scholarship, in your pocket</Text>
      <Text style={st.outBody}>Log in with your mobile number to see your athlete profile, applications and award. No password needed.</Text>
      <Link href="/login" asChild>
        <Button title="Log in with mobile number" onPress={() => undefined} />
      </Link>
    </View>
  );
}

const ACTIVE_AWARD = ['ACTIVE', 'RENEWAL_DUE', 'SUSPENDED', 'PENDING_SIGNATURE'];

function Dashboard() {
  const router = useRouter();
  const { user, signOut } = useAuth();
  const me = useApi<MeResponse>('/athletes/me');
  const apps = useApi<Page<Application>>('/applications/mine', { pageSize: 20 });
  const awards = useApi<Award[]>('/awards/mine');
  const envelopes = useApi<Envelope[]>('/esign/envelopes/mine');
  const [signingOut, setSigningOut] = useState(false);

  const all = [me, apps, awards, envelopes];
  const refreshing = all.some((q) => q.refreshing);
  const refreshAll = () => all.forEach((q) => void q.refresh());
  // Coming back from the profile screens: show the new status and to-dos.
  const first = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (first.current) {
        first.current = false;
        return;
      }
      void me.refresh();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []),
  );

  if (!me.data && me.loading) return <Loader label="Loading your profile…" />;
  if (!me.data) return <ErrorState message={me.error?.message ?? 'Could not load your profile.'} onRetry={() => all.forEach((q) => void q.reload())} />;

  const p = me.data.profile;
  const c = me.data.completeness;
  const name = [p.firstName, p.lastName].filter(Boolean).join(' ') || user?.fullName || 'Athlete';
  const award = awards.data?.find((a) => ACTIVE_AWARD.includes(a.status)) ?? awards.data?.[0];
  const pendingSign = envelopes.data?.filter((e) => e.status === 'SENT' || e.status === 'VIEWED') ?? [];
  const next = award?.progress?.nextRenewal;
  const items = apps.data?.items ?? [];

  return (
    <ScrollView contentContainerStyle={st.wrap} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refreshAll} tintColor={colors.brand600} />}>
      <View>
        <Text style={st.eyebrow}>Welcome back</Text>
        <Text style={st.name}>{name}</Text>
        <View style={st.idRow}>
          <Text style={st.muted}>Athlete ID {p.athleteCode ?? '—'}</Text>
          <Badge status={p.status} />
        </View>
      </View>

      {p.status === 'DRAFT' ? (
        <Notice
          tone="amber"
          title="Complete your athlete profile"
          action={<Button title="Continue your profile" variant="secondary" onPress={() => router.push('/profile')} />}
        >
          You need to finish the 4-step profile before you can apply. {c.missing.length} item{c.missing.length === 1 ? '' : 's'} left.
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
          action={<Button title="Sign on the athlete portal" variant="secondary" onPress={() => openPortal('/agreements')} />}
        >
          Your scholarship only starts (or continues) once you sign.
        </Notice>
      ) : null}
      {next && ['DUE', 'OVERDUE', 'SUSPENDED'].includes(next.status) ? (
        <Notice
          tone={next.status === 'DUE' ? 'amber' : 'red'}
          title={`Your Year ${next.yearNumber} renewal is ${next.status === 'DUE' ? `due in ${daysUntil(next.dueDate)} days` : 'overdue'}`}
          action={<Button title="Renew on the athlete portal" variant="secondary" onPress={() => openPortal('/renewals')} />}
        />
      ) : null}

      {award ? (
        <Card title="Your scholarship">
          <Text style={st.awardUni}>{award.universityName}</Text>
          <Text style={st.muted}>
            {award.programName}
            {award.sport ? ` · ${award.sport}` : ''}
          </Text>
          <View style={{ marginTop: space.sm }}>
            <Badge status={award.status} />
          </View>
          <View style={st.big}>
            <Text style={st.bigValue}>{money(award.totalValue, award.currency)}</Text>
            <Text style={st.muted}>
              total · {money(award.annualValue, award.currency)} per year for {award.durationYears} years
            </Text>
          </View>
          <Row label="Award no." value={award.awardNo} />
          <Row label="Years completed" value={`${award.progress?.yearsCompleted ?? 0} of ${award.durationYears}`} />
          <Row
            label="Next renewal"
            value={next ? `Year ${next.yearNumber} · ${date(next.dueDate)}` : award.status === 'PENDING_SIGNATURE' ? `Sign by ${date(award.agreementsDeadline)}` : 'All years renewed'}
          />
        </Card>
      ) : null}

      <Card title="Profile and documents">
        <NavRow title="Athlete profile" sub={p.status === 'DRAFT' ? `${c.missing.length} item${c.missing.length === 1 ? '' : 's'} left to complete` : 'Personal, academic and sports details'} onPress={() => router.push('/profile')} />
        <NavRow title="Documents" sub="Uploads, signed agreements and tax invoices" onPress={() => router.push('/profile/documents')} border />
      </Card>

      <Card title="Your applications">
        {apps.loading && !apps.data ? (
          <Text style={st.muted}>Loading…</Text>
        ) : apps.error && !apps.data ? (
          <Text style={st.muted}>{apps.error.message}</Text>
        ) : items.length === 0 ? (
          <View style={{ gap: space.md }}>
            <Text style={st.muted}>You have not applied for a scholarship yet.</Text>
            <Link href="/scholarships" asChild>
              <Button title="Browse scholarships" variant="secondary" onPress={() => undefined} />
            </Link>
          </View>
        ) : (
          items.map((a, i) => (
            <Pressable
              key={a.id}
              onPress={() => router.push({ pathname: '/application/[id]', params: { id: a.id } })}
              style={({ pressed }) => [st.app, i > 0 && st.appBorder, pressed && { opacity: 0.7 }]}
              accessibilityRole="button"
            >
              <View style={st.appHead}>
                <Text style={st.appName} numberOfLines={2}>
                  {a.programName}
                </Text>
                <Badge status={a.status} />
              </View>
              <Text style={st.muted}>{a.universityName}</Text>
              <Text style={st.small}>
                {a.applicationNo} · {a.submittedAt ? `submitted ${date(a.submittedAt)}` : `started ${date(a.createdAt)}`}
              </Text>
              {a.rejectionReason && ['REJECTED', 'UNIVERSITY_REJECTED'].includes(a.status) ? <Text style={st.reason}>{a.rejectionReason}</Text> : null}
            </Pressable>
          ))
        )}
      </Card>

      <Card title="Account">
        <Row label="Mobile" value={user?.phone ?? p.phone} />
        {p.email ? <Row label="Email" value={p.email} /> : null}
        {p.sports?.primarySport ? <Row label="Sport" value={p.sports.primarySport} /> : null}
        <Button title="Open the athlete portal" variant="secondary" onPress={() => openPortal()} style={{ marginTop: space.md }} />
        <Button title="Contact support" variant="secondary" onPress={() => router.push('/contact')} style={{ marginTop: space.sm }} />
        <Button
          title="Log out"
          variant="ghost"
          loading={signingOut}
          onPress={async () => {
            setSigningOut(true);
            await signOut();
          }}
        />
        <Button title="Request account deletion" variant="ghost" onPress={() => requestAccountDeletion({ phone: user?.phone ?? p.phone, athleteCode: p.athleteCode })} />
      </Card>
    </ScrollView>
  );
}

function NavRow({ title, sub, onPress, border }: { title: string; sub: string; onPress: () => void; border?: boolean }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [st.nav, border && st.appBorder, pressed && { opacity: 0.7 }]} accessibilityRole="button">
      <View style={{ flex: 1 }}>
        <Text style={st.appName}>{title}</Text>
        <Text style={st.muted}>{sub}</Text>
      </View>
      <Text style={st.chev}>›</Text>
    </Pressable>
  );
}

const st = StyleSheet.create({
  nav: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md },
  chev: { fontSize: 24, color: colors.slate400 },
  wrap: { padding: space.lg, gap: space.lg, paddingBottom: space.xxl },
  out: { flex: 1, justifyContent: 'center', padding: space.xl, gap: space.lg },
  outTitle: { fontSize: 26, fontWeight: '800', color: colors.ink },
  outBody: { fontSize: 15, lineHeight: 22, color: colors.slate600 },
  eyebrow: { color: colors.brand600, fontSize: 12, fontWeight: '800', letterSpacing: 1.2, textTransform: 'uppercase' },
  name: { fontSize: 30, fontWeight: '800', color: colors.ink, marginTop: 4 },
  idRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginTop: space.sm },
  muted: { color: colors.slate500, fontSize: 14 },
  small: { color: colors.slate400, fontSize: 12, marginTop: 2 },
  awardUni: { fontSize: 18, fontWeight: '800', color: colors.ink },
  big: { marginVertical: space.md },
  bigValue: { fontSize: 32, fontWeight: '800', color: colors.accent700 },
  app: { paddingVertical: space.md },
  appBorder: { borderTopWidth: 1, borderTopColor: colors.slate100 },
  appHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: space.sm },
  appName: { flex: 1, fontSize: 15, fontWeight: '700', color: colors.ink },
  reason: { fontSize: 13, color: '#991b1b', marginTop: space.xs },
});
