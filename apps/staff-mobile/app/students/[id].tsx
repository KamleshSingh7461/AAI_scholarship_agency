import { router, Stack, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { can } from '@aci/contracts';
import { useAuth } from '@/auth/auth-context';
import { day } from '@/lib/athletes';
import { money } from '@/lib/catalogue';
import { prettyPhone } from '@/lib/chats';
import { statusLabel, statusTone } from '@/lib/format';
import { mayRemindAward, type Award } from '@/lib/scholarships';
import { useApi } from '@/lib/use-api';
import { usePoll } from '@/lib/use-poll';
import { Badge, Button, Card, ErrorState, Loader, Notice, Row } from '@/ui/components';
import { RemindButton } from '@/ui/remind-button';
import { Screen } from '@/ui/screen';
import { Text } from '@/ui/text';
import { colors, space } from '@/ui/theme';

const signed = (d: string | null) => (d ? `Signed ${day(d)}` : 'Not signed yet');

/** One student: the scholarship, its agreements and each year of it. */
export default function StudentScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user, phone } = useAuth();
  const { data: a, error, refreshing, reload, refresh } = useApi<Award>(`/awards/${id}`);
  usePoll(reload, 60_000);
  if (!a) return error ? <ErrorState message={error.message} onRetry={reload} /> : <Loader />;
  const papers = can(user, 'agreements.read');
  const personal = can(user, 'documents.personal') && phone?.phone.idChecks === 'APPROVED';
  const open = (doc: string, title: string) => router.push({ pathname: '/file', params: { doc, title } });
  const parts = (
    [
      ['Tuition', a.tuitionPerYear],
      ['Hostel', a.roomPerYear],
      ['Food', a.foodPerYear],
      ['Other', a.otherPerYear],
    ] as const
  ).filter(([, v]) => v > 0);
  return (
    <Screen refreshing={refreshing} onRefresh={() => void refresh()}>
      <Stack.Screen options={{ title: a.athleteName }} />
      {a.suspensionReason && a.status === 'SUSPENDED' ? (
        <Notice tone="red" title="Suspended">
          {a.suspensionReason}
        </Notice>
      ) : null}
      {a.revokeReason ? (
        <Notice tone="red" title="Taken back">
          {a.revokeReason}
        </Notice>
      ) : null}
      <Card title={a.awardNo} right={<Badge label={statusLabel(a.status)} tone={statusTone(a.status)} />}>
        <Row label="University" value={a.universityName} />
        <Row label="Scholarship" value={a.programName} />
        <Row label="Athlete" value={[a.athleteCode, a.sport].filter(Boolean).join(', ')} />
        <Row label="WhatsApp" value={prettyPhone(a.whatsappNumber)} />
        <Row label="Email" value={a.athleteEmail ?? '—'} />
        {a.isMinor ? <Row label="Guardian" value={[a.guardian?.name, a.guardian?.phone].filter(Boolean).join(', ') || 'Under 18, no guardian entered'} /> : null}
        <Row label="Length" value={`${a.durationYears} years${a.currentYear ? `, now in year ${a.currentYear}` : ''}`} />
        <Row label="Dates" value={a.startDate ? `${day(a.startDate)} to ${day(a.endDate)}` : 'Starts when everything is signed'} last />
        {can(user, 'awards.remind') && mayRemindAward(a.status) ? <RemindButton path={`/awards/${id}/remind`} name={a.athleteName} last={a.lastReminderAt} onDone={reload} /> : null}
        {can(user, 'applications.read') ? <Button title="Open the application" variant="ghost" onPress={() => router.push({ pathname: '/applications/[id]', params: { id: a.applicationId } })} /> : null}
      </Card>

      <Card title="Agreements">
        <Row label="Scholarship" value={signed(a.scholarshipSignedAt)} />
        <Row label="Representation" value={signed(a.agencySignedAt)} />
        {a.status === 'PENDING_SIGNATURE' ? <Row label="To sign until" value={day(a.agreementsDeadline)} /> : null}
        <Row label="Admin fee" value={a.agencyFeeTotalInr ? `${money(a.agencyFeeTotalInr)}, ${statusLabel(a.agencyFeeStatus).toLowerCase()}` : statusLabel(a.agencyFeeStatus)} />
        <Row label="University’s confirmation" value={`${statusLabel(a.universityConfirmationStatus)}${a.universityConfirmationNote ? `: ${a.universityConfirmationNote}` : ''}`} last />
        {papers ? (
          <View style={{ gap: space.sm, marginTop: space.md }}>
            {a.scholarshipSignedDocumentId ? <Button title="Open the scholarship agreement" icon="document-text-outline" variant="secondary" onPress={() => open(a.scholarshipSignedDocumentId!, 'Scholarship agreement')} /> : null}
            {a.agencySignedDocumentId ? <Button title="Open the representation agreement" icon="document-text-outline" variant="secondary" onPress={() => open(a.agencySignedDocumentId!, 'Representation agreement')} /> : null}
          </View>
        ) : null}
      </Card>

      <Card title="Value">
        {parts.map(([label, v]) => (
          <Row key={label} label={`${label} per year`} value={money(v, a.currency)} />
        ))}
        <Row label="Together per year" value={money(a.annualValue, a.currency)} />
        <Row label={`All ${a.durationYears} years`} value={money(a.totalValue, a.currency)} last />
      </Card>

      {a.years?.map((y) => (
        <Card key={y.id} title={`Year ${y.yearNumber}, ${y.academicYear}`} right={<Badge label={statusLabel(y.status)} tone={statusTone(y.status)} />}>
          <Row label="Value" value={money(y.amount, a.currency)} />
          {y.yearNumber > 1 ? (
            <>
              <Row label={y.renewedAt ? 'Renewed' : 'Due'} value={day(y.renewedAt ?? y.dueDate)} />
              <Row label="Registration" value={y.registrationSubmittedAt ? `Sent ${day(y.registrationSubmittedAt)}` : 'Not sent yet'} />
              {y.registrationSubmittedAt ? <Row label="Course" value={[y.currentCourse, y.currentSemester, y.academicScore].filter(Boolean).join(', ') || '—'} /> : null}
              <Row label="Scholarship agreement" value={signed(y.scholarshipSignedAt)} />
              <Row label="Representation agreement" value={signed(y.agencySignedAt)} last />
              {y.registrationDocumentId ? (
                personal ? (
                  <Button title="Open the registration document" icon="document-text-outline" variant="secondary" style={{ marginTop: space.md }} onPress={() => open(y.registrationDocumentId!, 'Registration')} />
                ) : (
                  <Text style={{ fontSize: 13.5, color: colors.slate500, marginTop: space.sm }}>The registration document opens on phones approved for ID checks.</Text>
                )
              ) : null}
            </>
          ) : (
            <Row label="Starts" value={day(y.dueDate)} last />
          )}
        </Card>
      ))}
    </Screen>
  );
}
