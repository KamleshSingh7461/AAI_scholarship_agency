import { router, Stack, useLocalSearchParams } from 'expo-router';
import { can } from '@aci/contracts';
import { useAuth } from '@/auth/auth-context';
import { APP } from '@/lib/app-info';
import { money, stateOf, toDmy, type Scholarship } from '@/lib/catalogue';
import { statusLabel } from '@/lib/format';
import { useApi } from '@/lib/use-api';
import { usePoll } from '@/lib/use-poll';
import { Badge, Button, Card, ErrorState, Loader, Notice, Row } from '@/ui/components';
import { PublishCard } from '@/ui/publish-card';
import { Screen } from '@/ui/screen';
import { Text } from '@/ui/text';
import { space } from '@/ui/theme';

const PAID_BY: Record<string, string> = { UNIVERSITY: 'university pays', COMPANY: 'Alumni Connect India pays', STUDENT: 'student pays' };

/** One scholarship as it is now, and what waits for approval. */
export default function ScholarshipScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const { data: p, error, refreshing, reload, refresh } = useApi<Scholarship>(`/programs/${id}`);
  usePoll(reload, 60_000);
  if (!p) return error ? <ErrorState message={error.message} onRetry={reload} /> : <Loader />;
  const s = stateOf(p);
  const editor = can(user, 'catalogue.edit', 'catalogue.propose');
  const cost = (amount: number, by: string) => (amount ? `${money(amount, p.currency)}, ${PAID_BY[by]}` : '—');
  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <Stack.Screen options={{ title: p.code }} />
      <Card title="Scholarship" right={<Badge label={s.label} tone={s.tone} />}>
        <Text style={{ fontSize: 20, fontWeight: '800', marginBottom: space.sm }}>{p.name}</Text>
        {APP.oneUniversity ? null : <Row label="University" value={p.university?.name ?? '—'} />}
        <Row label="Kind" value={`${statusLabel(p.scholarshipType)}, ${p.coverageType === 'FULL' ? 'full' : 'partial'}`} />
        <Row label="Length" value={`${p.durationYears} years, from ${p.academicYear}`} />
        <Row label="Seats" value={`${p.seatsTotal} (${p.seatsAwarded} awarded, ${p.seatsReserved} held)`} />
        <Row label="Applications" value={[p.applicationOpensAt && `from ${toDmy(p.applicationOpensAt)}`, p.applicationClosesAt && `until ${toDmy(p.applicationClosesAt)}`].filter(Boolean).join(' ') || 'No dates set'} />
        <Row label="Course starts" value={toDmy(p.intakeDate) || '—'} last />
      </Card>
      <Card title="Value per year">
        <Row label="Full tuition" value={money(p.tuitionFullPerYear, p.currency)} />
        <Row label="Tuition covered" value={`${p.tuitionCoverageBps / 100}%, ${PAID_BY[p.tuitionBorneBy]}`} />
        <Row label="Hostel" value={cost(p.roomPerYear, p.roomBorneBy)} />
        <Row label="Food" value={cost(p.foodPerYear, p.foodBorneBy)} />
        <Row label="Other" value={cost(p.otherPerYear, p.otherBorneBy)} />
        <Row label="Scholarship per year" value={p.value ? money(p.value.annualValue, p.currency) : '—'} />
        <Row label="All years together" value={p.value ? money(p.value.totalValue, p.currency) : '—'} last />
      </Card>
      <Card title="Who can apply">
        <Row label="Sports" value={p.eligibleSports.join(', ') || 'All sports'} />
        <Row label="Gender" value={statusLabel(p.genderEligibility)} />
        <Row label="Age" value={[p.minAge && `from ${p.minAge}`, p.maxAge && `up to ${p.maxAge}`].filter(Boolean).join(' ') || 'Any'} />
        <Row label="Courses" value={p.courses.join(', ') || '—'} last={!p.eligibilityCriteria} />
        {p.eligibilityCriteria ? <Row label="Other rules" value={p.eligibilityCriteria} last /> : null}
      </Card>
      {p.university && p.university.status !== 'ACTIVE' ? <Notice title="The university is not public yet">{APP.oneUniversity ? 'Your page has to be public first, then this scholarship.' : 'Publish the university first, then this scholarship.'}</Notice> : null}
      <PublishCard kind="programs" item={p} onDone={reload} />
      {editor && p.status !== 'ARCHIVED' ? <Button title="Edit" variant="secondary" onPress={() => router.push({ pathname: '/catalogue/scholarship/edit', params: { id } })} /> : null}
      {editor ? <Button title="Copy to a new scholarship" variant="ghost" onPress={() => router.push({ pathname: '/catalogue/scholarship/edit', params: { from: id } })} /> : null}
    </Screen>
  );
}
