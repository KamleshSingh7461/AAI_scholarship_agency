import { router } from 'expo-router';
import { can } from '@aci/contracts';
import { useAuth } from '@/auth/auth-context';
import { day } from '@/lib/athletes';
import type { Allocation, University } from '@/lib/catalogue';
import { statusLabel, statusTone } from '@/lib/format';
import { useApi } from '@/lib/use-api';
import { Badge, Button, Card, EmptyState, ErrorState, Loader, Row } from '@/ui/components';
import { Section } from '@/ui/kpi';
import { Screen } from '@/ui/screen';
import { Text } from '@/ui/text';
import { colors, space } from '@/ui/theme';

const Letter = ({ doc, title }: { doc: string | null; title: string }) =>
  doc ? <Button title={`Open the ${title.toLowerCase()}`} icon="document-text-outline" variant="secondary" style={{ marginTop: space.sm }} onPress={() => router.push({ pathname: '/file', params: { doc, title } })} /> : null;

/** Seats agreed for each academic year, and the agreements behind them. */
export default function Seats() {
  const { user } = useAuth();
  const id = user?.universityId;
  const papers = can(user, 'partnerships.read');
  const seats = useApi<Allocation[]>(`/universities/${id}/allocations`);
  const uni = useApi<University>(papers ? `/universities/${id}` : null);
  if (!seats.data) return seats.error ? <ErrorState message={seats.error.message} onRetry={seats.reload} /> : <Loader />;
  return (
    <Screen refreshing={seats.refreshing} onRefresh={() => void Promise.all([seats.refresh(), uni.refresh()])}>
      <Section title="Seats per year">
        {seats.data.length ? null : <EmptyState title="No seats yet" body="The seats you agreed with Alumni Connect India for each year are shown here." />}
        {seats.data.map((a) => (
          <Card key={a.id} title={a.academicYear} right={<Badge label={a.status === 'OPEN' ? 'Open' : 'Closed'} tone={a.status === 'OPEN' ? 'green' : 'gray'} />}>
            <Row label="Seats" value={`${a.capacity}${a.rolledOverSeats ? `, ${a.rolledOverSeats} from the year before` : ''}`} />
            <Row label="In scholarships" value={String(a.assignedToPrograms)} />
            <Row label="Awarded" value={String(a.awarded)} last />
            {papers ? (
              <>
                <Letter doc={a.transferLetterDocumentId} title="Transfer letter" />
                <Letter doc={a.valuationLetterDocumentId} title="Valuation letter" />
              </>
            ) : null}
          </Card>
        ))}
      </Section>
      {papers && uni.data?.agreements?.length ? (
        <Section title="Agreements">
          {uni.data.agreements.map((x) => (
            <Card key={x.id} title={x.title} right={<Badge label={statusLabel(x.status)} tone={statusTone(x.status)} />}>
              {x.referenceNo ? <Row label="Number" value={x.referenceNo} /> : null}
              <Row label="From" value={day(x.effectiveDate)} />
              <Row label="Until" value={x.expiresAt ? day(x.expiresAt) : 'No end date'} last />
              <Letter doc={x.documentId} title="Document" />
            </Card>
          ))}
        </Section>
      ) : null}
      <Text style={{ fontSize: 13.5, lineHeight: 19, color: colors.slate500 }}>To add or change a year, ask Alumni Connect India.</Text>
    </Screen>
  );
}
