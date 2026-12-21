'use client';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { apiPatch, apiPost } from '@aci/web-shared';
import { can } from '@aci/contracts';
import { useAuth } from '@aci/web-shared/auth';
import { useApi } from '@aci/web-shared/hooks';
import { Button, PageHeader, PageLoader, Stat, StatusBadge, useToast } from '@aci/web-shared/ui';
import { PublishPanel } from '@/components/second-person';
import { ProgramForm } from '@/components/program-form';
import type { Program } from '@/lib/types';
import { BackLink } from '@/components/back-link';

const PUBLIC_SITE = process.env.NEXT_PUBLIC_PUBLIC_SITE_URL ?? 'http://localhost:3000';

export default function ProgramPage() {
  const { id } = useParams<{ id: string }>();
  const toast = useToast();
  const { user } = useAuth();
  const { data: p, mutate } = useApi<Program>(`/programs/${id}`);
  if (!p) return <PageLoader />;
  const rep = user?.role === 'UNIVERSITY_REP';
  const canEdit = p.status !== 'ARCHIVED' && can(user, 'catalogue.edit', 'catalogue.propose');
  const canPublish = can(user, 'catalogue.publish');
  const frozen = p.seatsReserved + p.seatsAwarded > 0;

  const setStatus = async (action: 'close' | 'archive') => {
    try {
      await apiPost(`/programs/${id}/${action}`);
      toast.success(`Program ${action}d`);
      void mutate();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  return (
    <div className="space-y-6">
      <BackLink to="/programs">{rep ? '← Scholarships' : '← Programs'}</BackLink>
      <PageHeader
        title={p.name}
        subtitle={rep ? p.code : `${p.code} · ${p.university?.name}`}
        actions={
          <>
            <StatusBadge status={p.status} />
            {p.status === 'PUBLISHED' && (
              <a href={`${PUBLIC_SITE}/scholarships/${p.slug}`} target="_blank" rel="noreferrer">
                <Button size="sm" variant="secondary">Public page</Button>
              </a>
            )}
            {can(user, 'catalogue.edit', 'catalogue.propose') && <Link href={`/programs/new?from=${p.id}`}><Button size="sm" variant="secondary">Copy</Button></Link>}
            {canPublish && p.status === 'PUBLISHED' && <Button size="sm" variant="secondary" onClick={() => setStatus('close')}>Close applications</Button>}
            {canPublish && p.status !== 'ARCHIVED' && <Button size="sm" variant="ghost" onClick={() => setStatus('archive')}>Archive</Button>}
          </>
        }
      />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
        <Stat label="Seats" value={p.seatsTotal} />
        <Stat label="Awarded" value={p.seatsAwarded} tone="green" />
        <Stat label="Reserved (awaiting signature)" value={p.seatsReserved} tone="amber" />
        <Stat label="Left" value={p.seatsLeft} />
      </div>
      <PublishPanel kind="programs" item={p} onDone={() => void mutate()} />
      {canEdit ? (
        <ProgramForm
          program={{ ...p, ...p.pendingChanges }}
          frozen={frozen}
          usdInrRate4={p.value.usdInrRate4}
          onSubmit={async (payload) => {
            try {
              const { universityId: _u, ...rest } = payload;
              const saved = await apiPatch<Program>(`/programs/${id}`, rest);
              toast.success(saved.pendingChanges ? rep ? 'Saved. The website changes once Alumni Connect India approves it.' : 'Saved. The website changes once a second person approves it.' : 'Saved');
              void mutate();
            } catch (e) {
              toast.error((e as Error).message);
            }
          }}
        />
      ) : (
        <p className="text-sm text-slate-500">You can look at this, but not change it.</p>
      )}
    </div>
  );
}
