import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { can } from '@aci/contracts';
import { useAuth } from '@/auth/auth-context';
import { IdCheckCard } from '@/auth/id-check-card';
import { ConfirmEmailCard } from '@/auth/confirm-email-card';
import { PushCard } from '@/auth/push-card';
import { useApprovals } from '@/lib/approvals';
import { money } from '@/lib/catalogue';
import { ago } from '@/lib/format';
import { alertsFor, duration, type ApplicationKpis, type ChatKpis, type CheckKpis, type MoneyKpis, type RequestKpis } from '@/lib/kpis';
import { REQUESTS } from '@/lib/requests';
import { areasFor } from '@/lib/rules';
import type { StaffPhone } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { usePoll } from '@/lib/use-poll';
import { useReminders } from '@/lib/use-reminders';
import { Card, NavRow, Notice } from '@/ui/components';
import { AlertList, DayBars, Section, Tiles } from '@/ui/kpi';
import { ReminderRow } from '@/ui/reminder-row';
import { HomeHead } from '@/ui/home-head';
import { Screen } from '@/ui/screen';
import { Text } from '@/ui/text';
import { colors, space, tones } from '@/ui/theme';

const waits = (since: string | null) => (since ? `Oldest ${ago(since)}` : 'Nobody waits');

/** The day at a glance: what is late, this person's figures, and their next follow-ups. */
export default function Home() {
  const { user, phone, checkPhone } = useAuth();
  const chats = useApi<ChatKpis>(can(user, 'inbox.use') ? '/notifications/whatsapp/inbox/kpis' : null);
  const requests = useApi<RequestKpis>(can(user, 'requests.manage') ? `${REQUESTS}/kpis` : null);
  const mayCheck = can(user, 'athletes.verify') && phone?.phone.idChecks === 'APPROVED';
  const checks = useApi<CheckKpis>(mayCheck ? '/athletes/kpis' : null);
  const applications = useApi<ApplicationKpis>(can(user, 'applications.review') ? '/applications/kpis' : null);
  const paid = useApi<MoneyKpis>(can(user, 'payments.read') ? '/payments/summary' : null);
  const phones = useApi<StaffPhone[]>(can(user, 'staff.manage') ? '/auth/phones' : null);
  const approvals = useApprovals();
  const reminders = useReminders();
  const all = [chats, requests, checks, applications, paid, phones, approvals];
  usePoll(chats.reload, 30_000);
  usePoll(() => Promise.all(all.slice(1).map((x) => x.reload())), 60_000);
  const [pulling, setPulling] = useState(false);

  const c = chats.data;
  const r = requests.data;
  const k = checks.data;
  const ap = applications.data;
  const leads = !!c?.people;
  const alerts = alertsFor({
    chats: c,
    requests: r,
    checks: k,
    applications: ap,
    approvals: approvals.count,
    phones: phones.data?.filter((p) => p.idChecks === 'ASKED').length ?? 0,
    remindersDue: reminders.due,
  });
  const failed = all.find((x) => x.error)?.error;
  const loading = all.some((x) => x.loading && !('data' in x && x.data)) && !alerts.length;
  // Those due are already an alert, so here only what is still ahead
  const next = [...reminders.groups.due, ...reminders.groups.today].slice(0, 3);
  const areas = areasFor(user);

  return (
    <View style={{ flex: 1 }}>
      <HomeHead />
      <Screen
        refreshing={pulling}
        onRefresh={async () => {
          setPulling(true);
          await Promise.all([checkPhone(), reminders.reload(), ...all.map((x) => x.reload())]);
          setPulling(false);
        }}
      >
        <ConfirmEmailCard />
        <Section title="Needs attention">
          <Card style={{ padding: 0 }}>
            {alerts.length ? (
              <AlertList alerts={alerts} onOpen={(a) => router.navigate(a.path)} />
            ) : (
              <View style={st.clear}>
                <Ionicons name={loading ? 'ellipsis-horizontal' : failed ? 'cloud-offline-outline' : 'checkmark-circle'} size={22} color={loading || failed ? colors.slate500 : tones.green.rule} />
                <Text style={{ flex: 1, fontSize: 15.5, fontWeight: '600' }}>{loading ? 'Looking for late work' : failed ? 'Could not check everything' : 'Nothing is late'}</Text>
              </View>
            )}
          </Card>
        </Section>
        {failed ? (
          <Notice tone="amber" title="Some figures could not be loaded">
            {failed.message}
          </Notice>
        ) : null}
        <IdCheckCard />
        <PushCard />

        {next.length ? (
          <Section title="Your reminders today">
            <Card style={{ padding: 0 }}>
              {next.map((x, i) => (
                <ReminderRow key={x.id} r={x} first={i === 0} />
              ))}
            </Card>
          </Section>
        ) : null}

        {can(user, 'inbox.use') ? (
          <Section title="WhatsApp chats" note="Last 7 days">
            <Tiles
              items={[
                { label: 'Waiting now', value: c?.waiting, sub: c && waits(c.oldestAt), bad: !!c?.late, onPress: () => router.navigate('/chats') },
                { label: 'With you', value: c?.mine.open, sub: c && `${c.mine.waiting} waiting for an answer` },
                { label: leads ? 'Team reply time' : 'Your reply time', value: c && duration((leads ? c.team : c.mine).medianMinutes), sub: c && `Typical wait, goal ${duration(c.targetMinutes)}`, bad: ((leads ? c?.team : c?.mine)?.medianMinutes ?? 0) > (c?.targetMinutes ?? 0) },
                { label: 'Answered in time', value: c && percent((leads ? c.team : c.mine).inTarget), sub: c && (leads ? `You ${percent(c.mine.inTarget)}` : `Team ${percent(c.team.inTarget)}`) },
              ]}
            />
            {c ? (
              <Card title={leads ? 'Answers by the team' : 'Your answers'}>
                <DayBars days={c.days.map((d) => ({ day: d.day, count: leads ? d.answered : d.mine }))} unit={['answer', 'answers']} />
              </Card>
            ) : null}
            {c?.people?.length ? (
              <Card title="Team">
                <View style={st.line}>
                  {['Name', 'Answers', 'Reply time', 'Open'].map((h, i) => (
                    <Text key={h} style={[st.th, i ? st.num : st.name]}>
                      {h}
                    </Text>
                  ))}
                </View>
                {c.people.slice(0, 12).map((p) => (
                  <View key={p.id} style={[st.line, st.rule]} accessible accessibilityLabel={`${p.name}: ${p.answered} answers, reply time ${duration(p.medianMinutes)}, ${p.open} open chats`}>
                    <Text style={[st.td, st.name]} numberOfLines={1}>
                      {p.id === user?.id ? 'You' : p.name}
                    </Text>
                    <Text style={[st.td, st.num]}>{p.answered}</Text>
                    <Text style={[st.td, st.num]}>{duration(p.medianMinutes)}</Text>
                    <Text style={[st.td, st.num]}>{p.open}</Text>
                  </View>
                ))}
              </Card>
            ) : null}
          </Section>
        ) : null}

        {can(user, 'requests.manage') ? (
          <Section title="University requests">
            <Tiles
              items={[
                { label: 'New', value: r?.status.NEW, sub: r && waits(r.oldestNewAt), bad: !!r?.late.count, onPress: () => router.navigate('/requests') },
                { label: 'Being checked', value: r?.status.IN_REVIEW },
                { label: 'With universities', value: r?.status.SENT, sub: r && (r.noAnswer.count ? `${r.noAnswer.count} over ${r.noAnswer.days} days` : 'None over 7 days'), bad: !!r?.noAnswer.count },
                { label: 'Sent this week', value: r?.sentWeek.team, sub: r && `${r.sentWeek.mine} by you` },
              ]}
            />
          </Section>
        ) : null}

        {mayCheck ? (
          <Section title="Profile checks">
            <Tiles
              items={[
                { label: 'To check', value: k?.waiting, sub: k && waits(k.oldestAt), bad: !!k?.late.count, onPress: () => router.navigate('/checks') },
                { label: 'Decided this week', value: k?.decidedWeek.team, sub: k && `${k.decidedWeek.mine} by you` },
              ]}
            />
          </Section>
        ) : null}

        {can(user, 'applications.review') ? (
          <Section title="Applications">
            <Tiles
              items={[
                { label: 'New', value: ap?.status.SUBMITTED, sub: ap && waits(ap.oldestNewAt), bad: !!ap?.late.count, onPress: () => router.navigate('/applications') },
                { label: 'Being checked', value: ap?.status.UNDER_REVIEW, sub: ap && `${ap.decidedWeek.team} decided this week, ${ap.decidedWeek.mine} by you` },
                { label: 'With universities', value: ap?.status.FORWARDED_TO_UNIVERSITY, sub: ap && (ap.noAnswer.count ? `${ap.noAnswer.count} over ${ap.noAnswer.days} days` : 'None over 7 days'), bad: !!ap?.noAnswer.count },
                { label: 'Renewals overdue', value: ap?.renewals.overdue, sub: ap && `${ap.renewals.due} more due soon`, bad: !!ap?.renewals.overdue, onPress: () => router.navigate('/renewals') },
              ]}
            />
          </Section>
        ) : null}

        {can(user, 'payments.read') ? (
          <Section title="Payments" note="Since the start">
            <Tiles
              items={[
                { label: 'Received, after refunds', value: paid.data && money(paid.data.netInr), sub: paid.data && `${paid.data.paidCount} payments` },
                { label: 'Refunded', value: paid.data && money(paid.data.refundedInr) },
              ]}
            />
          </Section>
        ) : null}

        {can(user, 'catalogue.edit') && !can(user, 'requests.manage') ? (
          <Card style={{ padding: 0 }}>
            <NavRow first title="Universities and scholarships" sub="Prepare drafts and send them for approval" icon="school-outline" onPress={() => router.navigate('/catalogue')} />
          </Card>
        ) : null}
        {!areas.length ? <Text style={{ color: colors.slate600, lineHeight: 21 }}>Your role has nothing in the app yet. Please use the web portal.</Text> : null}
      </Screen>
    </View>
  );
}

const percent = (n: number | null) => (n === null ? '—' : `${n}%`);

const st = StyleSheet.create({
  clear: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.lg },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: 9 },
  rule: { borderTopWidth: 1, borderTopColor: colors.line },
  th: { fontSize: 12.5, color: colors.slate500 },
  td: { fontSize: 14.5 },
  name: { flex: 1.5 },
  num: { flex: 1, textAlign: 'right' },
});
