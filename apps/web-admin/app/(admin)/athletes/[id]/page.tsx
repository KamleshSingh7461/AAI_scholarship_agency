'use client';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { can } from '@aci/contracts';
import { useAuth } from '@aci/web-shared/auth';
import { useApi } from '@aci/web-shared/hooks';
import { Card, PageHeader, StatusBadge, Table, Td, Th } from '@aci/web-shared/ui';
import { date } from '@aci/web-shared';
import { AthleteDossier } from '@/components/athlete-dossier';
import type { Application, Paged } from '@/lib/types';
import { BackLink } from '@/components/back-link';

interface UniversityRequest {
  id: string;
  universityName: string;
  status: string;
  staffNote: string | null;
  requestedAt: string;
}
const REQUEST_LABEL: Record<string, string> = { NEW: 'New', IN_REVIEW: 'Being checked', SENT: 'Sent to university', INTERESTED: 'University interested', NOT_SELECTED: 'Not selected', CONVERTED: 'Scholarship application', WITHDRAWN: 'Withdrawn' };

export default function AthletePage() {
  const { user } = useAuth();
  return can(user, 'athletes.profile') ? <FullProfile /> : <Basics />;
}

/** For roles that work with athletes but do not check their identity: no address, birth date, guardian or documents. */
function Basics() {
  const { id } = useParams<{ id: string }>();
  const { data: a } = useApi<{ fullName: string | null; athleteCode: string; status: string; phone: string; primarySport: string | null; city: string | null; state: string | null }>(`/athletes/${id}/basics`);
  return (
    <div className="space-y-6">
      <BackLink to="/athletes">← Athletes</BackLink>
      <PageHeader title={a?.fullName ?? 'Athlete'} subtitle={a?.athleteCode} actions={a && <StatusBadge status={a.status} />} />
      {a && (
        <Card title="Contact">
          <p className="text-sm">{[a.phone, a.primarySport, [a.city, a.state].filter(Boolean).join(', ')].filter(Boolean).join(' · ')}</p>
          <p className="mt-3 text-xs text-slate-500">Personal details and documents are only open to people who check them.</p>
        </Card>
      )}
    </div>
  );
}

function FullProfile() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const { data: dossier } = useApi<{ profile: { userId: string; firstName: string; lastName: string | null; athleteCode: string } }>(`/athletes/${id}`);
  const { data: apps } = useApi<Paged<Application>>(dossier ? '/applications' : null, { athleteUserId: dossier?.profile.userId, pageSize: 50 });
  const staff = can(user, 'athletes.verify');
  const { data: requests } = useApi<Paged<UniversityRequest>>(dossier && staff ? '/applications/university-requests' : null, { athleteUserId: dossier?.profile.userId, pageSize: 50 });
  return (
    <div className="space-y-6">
      <BackLink to="/athletes">← Athletes</BackLink>
      <PageHeader title={dossier ? `${dossier.profile.firstName ?? ''} ${dossier.profile.lastName ?? ''}` : 'Athlete'} subtitle={dossier?.profile.athleteCode} />
      <AthleteDossier profileId={id} canReview={staff} />
      <Card title="Applications" padded={false}>
        <Table>
          <thead>
            <tr>
              <Th>Application</Th>
              <Th>Scholarship</Th>
              <Th>Created</Th>
              <Th>Status</Th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {apps?.items.map((a) => (
              <tr key={a.id}>
                <Td><Link href={`/applications/${a.id}`} className="font-mono text-xs font-semibold text-brand-700">{a.applicationNo}</Link></Td>
                <Td>{a.programName} · {a.universityName}</Td>
                <Td>{date(a.createdAt)}</Td>
                <Td><StatusBadge status={a.status} /></Td>
              </tr>
            ))}
            {apps?.items.length === 0 && (
              <tr><Td colSpan={4} className="text-slate-500">No applications.</Td></tr>
            )}
          </tbody>
        </Table>
      </Card>
      {!!requests?.items.length && (
        <Card title="University requests" padded={false}>
          <Table>
            <thead>
              <tr>
                <Th>University</Th>
                <Th>Applied</Th>
                <Th>Note</Th>
                <Th>Status</Th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {requests.items.map((r) => (
                <tr key={r.id}>
                  <Td>{r.universityName}</Td>
                  <Td>{date(r.requestedAt)}</Td>
                  <Td>{r.staffNote ?? '—'}</Td>
                  <Td>
                    <Link href={`/university-requests?status=${r.status}&q=${encodeURIComponent(dossier?.profile.athleteCode ?? '')}`} className="font-semibold text-brand-700">
                      {REQUEST_LABEL[r.status] ?? r.status}
                    </Link>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card>
      )}
    </div>
  );
}
