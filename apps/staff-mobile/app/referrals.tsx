import { useState } from 'react';
import { Share, View } from 'react-native';
import { day, PROFILE_STATUS } from '@/lib/athletes';
import { statusLabel } from '@/lib/format';
import { useApi } from '@/lib/use-api';
import { Badge, Button, Card, EmptyState, ErrorState, Loader, Row } from '@/ui/components';
import { Chips } from '@/ui/chips';
import { Section, Tiles } from '@/ui/kpi';
import { Screen } from '@/ui/screen';
import { Display, Text } from '@/ui/text';
import { colors, space } from '@/ui/theme';

interface Points {
  referrals: number;
  profilesCompleted: number;
  memberships: number;
  adminFees: number;
  membershipPoints: number;
  adminFeePoints: number;
  totalPoints: number;
}
interface Mine {
  links: { code: string; active: boolean; signupLink: string; websiteLink: string }[];
  me: { name: string; designation: string | null; employeeId: string | null; team: string | null; city: string | null; addedOn: string } | null;
  period: Points | null;
  monthly: ({ month: string } & Points)[];
  history: {
    name: string | null;
    athleteCode?: string | null;
    profileStatus?: string;
    sport?: string | null;
    phone?: string | null;
    signedUpAt: string;
    membershipAt: string | null;
    adminFeeAt: string | null;
    membershipPoints: number;
    adminFeePoints: number;
  }[];
}

const monthName = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString('en-IN', { month: 'short', year: 'numeric', timeZone: 'UTC' });
const share = (message: string) => void Share.share({ message }).catch(() => undefined);

/** The person's own referral code: share it, who signed up with it, and the points earned. */
export default function Referrals() {
  const [month, setMonth] = useState('ALL');
  const { data, error, refreshing, reload, refresh } = useApi<Mine>('/marketing/my-referrals', { month: month === 'ALL' ? undefined : month });
  if (!data) return error ? <ErrorState message={error.message} onRetry={reload} /> : <Loader />;
  if (!data.links.length) {
    return (
      <Screen>
        <EmptyState title="No referral code yet" body="Ask your manager to add your mobile number to a referral code, in the web portal under Membership & rewards." />
      </Screen>
    );
  }
  const p = data.period;
  const months = data.monthly.filter((m) => m.referrals + m.profilesCompleted + m.memberships + m.adminFees > 0 || m.month === month);
  return (
    <Screen refreshing={refreshing} onRefresh={() => void refresh()}>
      {data.links.map((l) => (
        <Card key={l.code} title="Your code" right={<Badge label={l.active ? 'Active' : 'Off'} tone={l.active ? 'green' : 'gray'} />}>
          <Display size={28}>{l.code}</Display>
          <Text style={{ marginTop: 4, marginBottom: space.md, fontSize: 14.5, lineHeight: 21, color: colors.slate600 }}>
            {l.active ? 'Athletes who sign up with it are credited to you.' : 'This code is switched off, so new sign-ups are not credited. Ask your manager.'}
          </Text>
          <View style={{ gap: space.sm }}>
            <Button title="Share an invite" icon="share-outline" disabled={!l.active} onPress={() => share(`Join Alumni Connect India and apply for sports scholarships. Sign up with my referral code ${l.code}: ${l.signupLink}`)} />
            <Button title="Share only the website link" variant="secondary" disabled={!l.active} onPress={() => share(l.websiteLink)} />
          </View>
        </Card>
      ))}
      <Section title={month === 'ALL' ? 'Since you started' : monthName(month)}>
        <Chips value={month} onChange={setMonth} options={[{ value: 'ALL', label: 'All' }, ...months.map((m) => ({ value: m.month, label: monthName(m.month) }))]} />
        <Tiles
          items={[
            { label: 'Points', value: p?.totalPoints },
            { label: 'Signed up', value: p?.referrals, sub: p ? `${p.profilesCompleted} finished the profile` : undefined },
            { label: 'Memberships', value: p?.memberships, sub: p ? `${p.membershipPoints} points` : undefined },
            { label: 'Admin fees paid', value: p?.adminFees, sub: p ? `${p.adminFeePoints} points` : undefined },
          ]}
        />
      </Section>
      <Card title="Athletes with your code">
        {data.history.length ? (
          data.history.map((h, i) => (
            <View key={`${h.signedUpAt}-${i}`} style={[{ paddingVertical: 11, gap: 2 }, i > 0 && { borderTopWidth: 1, borderTopColor: colors.line }]}>
              <View style={{ flexDirection: 'row', gap: space.sm }}>
                <Text style={{ flex: 1, fontSize: 15.5, fontWeight: '700' }}>{h.name ?? 'No name yet'}</Text>
                <Text style={{ fontSize: 14, fontWeight: '700' }}>{h.membershipPoints + h.adminFeePoints} points</Text>
              </View>
              <Text style={{ fontSize: 13.5, color: colors.slate600 }}>{[h.athleteCode, h.sport, h.phone].filter(Boolean).join(' · ')}</Text>
              <Text style={{ fontSize: 13, color: colors.slate500 }}>
                {[`Signed up ${day(h.signedUpAt)}`, h.profileStatus ? `profile: ${(PROFILE_STATUS[h.profileStatus]?.label ?? statusLabel(h.profileStatus)).toLowerCase()}` : null, h.membershipAt ? 'member' : null, h.adminFeeAt ? 'admin fee paid' : null].filter(Boolean).join(' · ')}
              </Text>
            </View>
          ))
        ) : (
          <Text style={{ color: colors.slate600 }}>Nobody in this time.</Text>
        )}
      </Card>
      {data.me ? (
        <Card title="As your manager has you">
          <Row label="Name" value={data.me.name} />
          <Row label="Job" value={data.me.designation ?? '—'} />
          <Row label="Employee ID" value={data.me.employeeId ?? '—'} />
          <Row label="Team" value={[data.me.team, data.me.city].filter(Boolean).join(', ') || '—'} />
          <Row label="In the programme since" value={day(data.me.addedOn)} last />
        </Card>
      ) : null}
    </Screen>
  );
}
