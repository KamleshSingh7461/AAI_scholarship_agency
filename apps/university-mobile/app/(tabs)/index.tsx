import { Ionicons } from '@expo/vector-icons';
import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { can } from '@aci/contracts';
import { useAuth } from '@/auth/auth-context';
import { ConfirmEmailCard } from '@/auth/confirm-email-card';
import { PushCard } from '@/auth/push-card';
import { stateOf, type Scholarship, type University } from '@/lib/catalogue';
import { ago } from '@/lib/format';
import { CONFIRMING, shortRupees, STAGE } from '@/lib/stages';
import type { Page } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { usePoll } from '@/lib/use-poll';
import { Card, NavRow, Notice } from '@/ui/components';
import { HomeHead } from '@/ui/home-head';
import { AlertList, Section, Tiles } from '@/ui/kpi';
import { Screen } from '@/ui/screen';
import { Text } from '@/ui/text';
import { colors, space, tones } from '@/ui/theme';

interface Dashboard {
  totals: { students: number; scholarshipValueInr: number };
  pipeline: Record<string, number>;
  awaitingApproval: number;
  statusCounts: Record<string, number>;
  recentActivity: { applicationNo: string; athleteName: string; to: string; at: string }[];
}
interface Alert {
  key: string;
  tone: 'red' | 'amber';
  title: string;
  sub: string;
  to: Href;
}
const n = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/** What waits for this person, and the university's scholarships at a glance. */
export default function Home() {
  const { user, checkPhone } = useAuth();
  const proposes = can(user, 'catalogue.propose');
  const dash = useApi<Dashboard>('/awards/dashboard', { period: 'year' });
  const requests = useApi<Page<unknown>>(can(user, 'requests.answer') ? '/applications/received-requests' : null, { status: 'SENT', pageSize: 1 });
  const confirms = useApi<Page<unknown>>(can(user, 'awards.registration') ? '/awards' : null, { status: 'ACTIVE', confirmation: 'PENDING', pageSize: 1 });
  const programs = useApi<Page<Scholarship>>('/programs', { pageSize: 100 });
  const uni = useApi<University>(user?.universityId ? `/universities/${user.universityId}` : null);
  const all = [dash, requests, confirms, programs, uni];
  usePoll(() => Promise.all(all.map((x) => x.reload())), 60_000);
  const [pulling, setPulling] = useState(false);

  const d = dash.data;
  const decide = d && can(user, 'awards.record') ? (d.pipeline.FORWARDED_TO_UNIVERSITY ?? 0) - d.awaitingApproval : 0;
  const items = programs.data?.items ?? [];
  const live = items.filter((p) => p.status === 'PUBLISHED');
  const left = (p: Scholarship) => p.seatsTotal - p.seatsAwarded - p.seatsReserved;
  const returned = proposes ? items.filter((p) => p.returnNote) : [];
  const drafts = proposes ? items.filter((p) => p.status === 'DRAFT' && !p.submittedAt && !p.returnNote).length : 0;
  const alerts = (
    [
      decide > 0 && { key: 'applications', tone: 'red', title: `${n(decide, 'application waits', 'applications wait')} for your decision`, sub: 'Look at the athlete, then approve or reject', to: '/applications' },
      !!requests.data?.total && { key: 'requests', tone: 'amber', title: `${n(requests.data.total, 'athlete', 'athletes')} would like to join you`, sub: 'Say if you are interested', to: '/requests' },
      !!confirms.data?.total && { key: 'checks', tone: 'amber', title: `${n(confirms.data.total, 'signed scholarship needs', 'signed scholarships need')} your confirmation`, sub: 'Confirm that your university gives it', to: { pathname: '/students', params: { tab: 'TO_CONFIRM' } } },
      returned.length > 0 && { key: 'approvals', tone: 'amber', title: `${n(returned.length, 'scholarship was', 'scholarships were')} sent back`, sub: 'Correct it and send it again', to: '/scholarships' },
      can(user, 'universities.profile') && !!uni.data?.returnNote && { key: 'page', tone: 'amber', title: 'Your public page was sent back', sub: 'Correct it and send it again', to: '/page' },
      drafts > 0 && { key: 'drafts', tone: 'amber', title: `${n(drafts, 'scholarship is', 'scholarships are')} still a draft`, sub: 'Send it for approval to have it published', to: '/scholarships' },
    ] as (Alert | false)[]
  ).filter((a): a is Alert => !!a);
  const failed = all.find((x) => x.error)?.error;
  const loading = !alerts.length && !failed && (!d || !programs.data);

  return (
    <View style={{ flex: 1 }}>
      <HomeHead title={uni.data?.name} />
      <Screen
        refreshing={pulling}
        onRefresh={async () => {
          setPulling(true);
          await Promise.all([checkPhone(), ...all.map((x) => x.reload())]);
          setPulling(false);
        }}
      >
        <ConfirmEmailCard />
        <Section title="Waiting for you">
          <Card style={{ padding: 0 }}>
            {alerts.length ? (
              <AlertList alerts={alerts} onOpen={(a) => router.navigate(a.to)} />
            ) : (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.lg }}>
                <Ionicons name={loading ? 'ellipsis-horizontal' : failed ? 'cloud-offline-outline' : 'checkmark-circle'} size={22} color={loading || failed ? colors.slate500 : tones.green.rule} />
                <Text style={{ flex: 1, fontSize: 15.5, fontWeight: '600' }}>{loading ? 'Looking for open work' : failed ? 'Could not check everything' : 'Nothing waits for you'}</Text>
              </View>
            )}
          </Card>
        </Section>
        {failed ? (
          <Notice tone="amber" title="Some figures could not be loaded">
            {failed.message}
          </Notice>
        ) : null}
        <PushCard />

        <Section title="At a glance">
          <Tiles
            items={[
              { label: 'Students', value: d?.totals.students, sub: 'With a signed scholarship', onPress: () => router.navigate('/students') },
              { label: 'Value given', value: d && shortRupees(d.totals.scholarshipValueInr), sub: 'All years together' },
              { label: 'Being confirmed', value: d?.awaitingApproval, sub: 'Approved by you', onPress: () => router.navigate({ pathname: '/applications', params: { tab: CONFIRMING } }) },
              { label: 'Athletes signing', value: d && (d.pipeline.AGREEMENTS_PENDING ?? 0), sub: 'A seat is reserved', onPress: () => router.navigate({ pathname: '/applications', params: { tab: 'AGREEMENTS_PENDING' } }) },
              { label: 'Seats left', value: programs.data && live.reduce((x, p) => x + left(p), 0), sub: `Of ${live.reduce((x, p) => x + p.seatsTotal, 0)} on the website`, onPress: () => router.navigate('/scholarships') },
              { label: 'Renewals due', value: d && (d.statusCounts.RENEWALS_DUE ?? 0), sub: 'Students who register again', onPress: () => router.navigate('/renewals') },
            ]}
          />
        </Section>

        {live.length ? (
          <Section title="Scholarships on the website">
            <Card style={{ padding: 0 }}>
              {live.slice(0, 5).map((p, i) => (
                <NavRow key={p.id} first={i === 0} title={p.name} sub={[`${left(p)} of ${p.seatsTotal} seats left`, p.academicYear, p.pendingChanges && stateOf(p).label].filter(Boolean).join(' · ')} onPress={() => router.push({ pathname: '/catalogue/scholarship/[id]', params: { id: p.id } })} />
              ))}
              {live.length > 5 ? <NavRow title={`All ${live.length} scholarships`} onPress={() => router.navigate('/scholarships')} /> : null}
            </Card>
          </Section>
        ) : null}

        {d?.recentActivity.length ? (
          <Section title="What happened last">
            <Card>
              {d.recentActivity.slice(0, 6).map((a, i) => (
                <View key={i} style={[{ paddingVertical: 9, gap: 2 }, i > 0 && { borderTopWidth: 1, borderTopColor: colors.line }]}>
                  <Text style={{ fontSize: 15, fontWeight: '700' }}>{a.athleteName}</Text>
                  <Text style={{ fontSize: 13.5, color: colors.slate600 }}>
                    {a.to === 'FORWARDED_TO_UNIVERSITY' ? 'Sent to you' : (STAGE[a.to]?.label ?? a.to)} · {ago(a.at)}
                  </Text>
                </View>
              ))}
            </Card>
          </Section>
        ) : null}
      </Screen>
    </View>
  );
}
