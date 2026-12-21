'use client';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { apiPost } from '@aci/web-shared';
import { useAuth } from '@aci/web-shared/auth';
import { useApi } from '@aci/web-shared/hooks';
import { PageHeader, PageLoader, useToast } from '@aci/web-shared/ui';
import { ProgramForm } from '@/components/program-form';
import type { Program } from '@/lib/types';

function NewProgramInner() {
  const router = useRouter();
  const toast = useToast();
  const params = useSearchParams();
  const { user } = useAuth();
  const rep = user?.role === 'UNIVERSITY_REP';
  const universityId = rep ? (user?.universityId ?? undefined) : (params.get('universityId') ?? undefined);
  // "Copy": the same scholarship for other courses, fees or a new year
  const from = params.get('from');
  const { data: copyOf, error } = useApi<Program>(from ? `/programs/${from}` : null);
  if (from && !copyOf && !error) return <PageLoader />;
  return (
    <div>
      <PageHeader title={copyOf ? `Copy of ${copyOf.name}` : 'New scholarship'} breadcrumb={rep ? 'Home / Scholarships / New' : 'Home / Programs / New'} subtitle={rep ? 'It starts as a draft. Send it for approval when ready: Alumni Connect India checks it and publishes it.' : 'Programs start as drafts. Send it for approval when ready: a second person publishes it.'} />
      <ProgramForm
        universityId={universityId}
        copyOf={copyOf}
        onSubmit={async (payload) => {
          try {
            const p = await apiPost<Program>('/programs', payload);
            toast.success(`${p.name} is saved as a draft (${p.code})`);
            router.push(`/programs/${p.id}`);
          } catch (e) {
            toast.error((e as Error).message);
          }
        }}
      />
    </div>
  );
}

export default function NewProgramPage() {
  return (
    <Suspense fallback={<PageLoader />}>
      <NewProgramInner />
    </Suspense>
  );
}
