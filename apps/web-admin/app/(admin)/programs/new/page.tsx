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
      <PageHeader title={copyOf ? `Copy of ${copyOf.name}` : 'New scholarship'} breadcrumb="Home / Scholarships / New" subtitle="Three short steps. The panel shows what the athlete gets as you fill it in." />
      <ProgramForm
        universityId={universityId}
        copyOf={copyOf}
        onSubmit={async (payload, send) => {
          let p: Program;
          try {
            p = await apiPost<Program>('/programs', payload);
          } catch (e) {
            toast.error((e as Error).message);
            return;
          }
          // From here on it exists: a problem with sending must not lead to a second one.
          try {
            if (send) await apiPost(`/programs/${p.id}/submit`, {});
            toast.success(send ? `${p.name} is created and sent for approval` : `${p.name} is saved as a draft`);
          } catch (e) {
            toast.error(`Saved as a draft, but not sent: ${(e as Error).message}`);
          }
          router.push(`/programs/${p.id}`);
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
