import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { can } from '@aci/contracts';
import { useAuth } from '@/auth/auth-context';
import { api } from '@/lib/api';
import { day } from '@/lib/athletes';
import { money } from '@/lib/catalogue';
import { prettyPhone } from '@/lib/chats';
import { statusLabel, statusTone } from '@/lib/format';
import type { Letter } from '@/lib/letter';
import type { UniversityAward } from '@/lib/types-university';
import { useApi } from '@/lib/use-api';
import { usePoll } from '@/lib/use-poll';
import { Badge, Button, Card, ErrorState, Loader, Notice, Row } from '@/ui/components';
import { Field } from '@/ui/field';
import { Choice } from '@/ui/form';
import { LetterField } from '@/ui/letter-field';
import { Screen } from '@/ui/screen';
import { Text } from '@/ui/text';
import { colors, space } from '@/ui/theme';
import { useToast } from '@/ui/toast';

const signed = (d: string | null) => (d ? `Signed ${day(d)}` : 'Not signed yet');
const openFile = (doc: string, title: string) => router.push({ pathname: '/file', params: { doc, title } });

/** One student: the scholarship, its agreement, each year of it, and the university's confirmation. */
export default function StudentScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const { data: a, error, refreshing, reload, refresh } = useApi<UniversityAward>(`/awards/${id}`);
  usePoll(reload, 60_000);
  if (!a) return error ? <ErrorState message={error.message} onRetry={reload} /> : <Loader />;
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
      {a.grantDate && can(user, 'awards.registration') ? <Confirmation a={a} reload={reload} /> : null}
      <Card title={a.awardNo} right={<Badge label={statusLabel(a.status)} tone={statusTone(a.status)} />}>
        <Row label="Scholarship" value={a.programName} />
        <Row label="Athlete" value={[a.athleteCode, a.sport].filter(Boolean).join(', ')} />
        {a.whatsappNumber ? <Row label="WhatsApp" value={prettyPhone(a.whatsappNumber)} /> : null}
        {a.athleteEmail ? <Row label="Email" value={a.athleteEmail} /> : null}
        {a.isMinor ? <Row label="Guardian" value={[a.guardian?.name, a.guardian?.phone].filter(Boolean).join(', ') || 'Under 18'} /> : null}
        {a.contactsShared === false ? <Row label="Contact" value="Through Alumni Connect India until the scholarship is awarded" /> : null}
        <Row label="Length" value={`${a.durationYears} years${a.currentYear ? `, now in year ${a.currentYear}` : ''}`} />
        <Row label="Dates" value={a.startDate ? `${day(a.startDate)} to ${day(a.endDate)}` : 'Starts when everything is signed'} last />
        <Button title="Open the application" variant="ghost" onPress={() => router.push({ pathname: '/applications/[id]', params: { id: a.applicationId } })} />
      </Card>

      <Card title="Agreement">
        <Row label="Scholarship agreement" value={signed(a.scholarshipSignedAt)} last={a.status !== 'PENDING_SIGNATURE'} />
        {a.status === 'PENDING_SIGNATURE' ? <Row label="To sign until" value={day(a.agreementsDeadline)} last /> : null}
        {a.scholarshipSignedDocumentId && can(user, 'agreements.read') ? <Button title="Open the agreement" icon="document-text-outline" variant="secondary" style={{ marginTop: space.md }} onPress={() => openFile(a.scholarshipSignedDocumentId!, 'Scholarship agreement')} /> : null}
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
              <Row label="Scholarship agreement" value={signed(y.scholarshipSignedAt)} last />
              {y.registrationDocumentId && can(user, 'documents.personal') ? <Button title="Open the registration document" icon="document-text-outline" variant="secondary" style={{ marginTop: space.md }} onPress={() => openFile(y.registrationDocumentId!, 'Registration')} /> : null}
            </>
          ) : (
            <Row label="Starts" value={day(y.dueDate)} last />
          )}
        </Card>
      ))}
    </Screen>
  );
}

/** The university says in writing that it gives this scholarship. */
function Confirmation({ a, reload }: { a: UniversityAward; reload: () => Promise<unknown> }) {
  const toast = useToast();
  const [status, setStatus] = useState<'CONFIRMED' | 'DISPUTED' | null>(null);
  const [note, setNote] = useState('');
  const [letter, setLetter] = useState<Letter | null>(null);
  const [busy, setBusy] = useState(false);
  const given = a.universityConfirmationStatus;
  const save = async () => {
    setBusy(true);
    try {
      await api(`/awards/${a.id}/university-confirmation`, { body: { status, note: note.trim() || undefined, documentId: letter?.id } });
      toast(status === 'CONFIRMED' ? 'Scholarship confirmed' : 'Sent to Alumni Connect India');
      setStatus(null);
      setNote('');
      setLetter(null);
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      await reload();
      setBusy(false);
    }
  };
  return (
    <Card title="Your confirmation" right={<Badge label={given === 'PENDING' ? 'Not given yet' : statusLabel(given)} tone={statusTone(given)} />}>
      {status ? (
        <View style={{ gap: space.lg }}>
          <Choice label="What do you confirm?" options={[{ value: 'CONFIRMED', label: 'All is correct' }, { value: 'DISPUTED', label: 'Something is wrong' }]} value={status} onChange={setStatus} />
          <Field label={status === 'DISPUTED' ? 'What is wrong?' : 'Note (optional)'} value={note} onChangeText={setNote} multiline maxLength={1000} />
          <LetterField about="AWARD_CONFIRMATION" value={letter} onChange={setLetter} />
          <View style={{ gap: space.sm }}>
            <Button title="Send" loading={busy} disabled={status === 'DISPUTED' && note.trim().length < 3} onPress={() => void save()} />
            <Button title="Cancel" variant="ghost" disabled={busy} onPress={() => setStatus(null)} />
          </View>
        </View>
      ) : (
        <>
          <Text style={{ fontSize: 14.5, lineHeight: 21, color: colors.slate600 }}>
            {given === 'PENDING' ? `Please confirm that your university gives ${a.athleteName} this scholarship, as described below.` : `Given ${day(a.universityConfirmedAt)}${a.universityConfirmationNote ? `: ${a.universityConfirmationNote}` : ''}`}
          </Text>
          <View style={{ gap: space.sm, marginTop: space.md }}>
            <Button title={given === 'PENDING' ? 'Confirm the scholarship' : 'Change it'} variant={given === 'PENDING' ? 'primary' : 'secondary'} onPress={() => setStatus('CONFIRMED')} />
            {a.universityConfirmationDocumentId ? <Button title="Open the letter" icon="document-text-outline" variant="ghost" onPress={() => openFile(a.universityConfirmationDocumentId!, 'Confirmation letter')} /> : null}
          </View>
        </>
      )}
    </Card>
  );
}
