'use client';
import { can } from '@aci/contracts';
import { useAuth } from '@aci/web-shared/auth';
import { useApi } from '@aci/web-shared/hooks';
import { Alert, PageHeader, PageLoader } from '@aci/web-shared/ui';
import { PublishPanel } from '@/components/second-person';
import { UniversityProfileEditor } from '@/components/university-profile-editor';
import type { University } from '@/lib/types';

/** The university's own login: edit the public profile (logo, cover, gallery, details). */
export default function UniversityProfilePage() {
  const { user } = useAuth();
  const universityId = user?.universityId ?? null;
  const { data: u, mutate } = useApi<University>(universityId ? `/universities/${universityId}` : null);

  if (!universityId) return <Alert tone="warning">Your account is not linked to a university. Please contact Alumni Connect India.</Alert>;
  if (!u) return <PageLoader />;
  return (
    <div className="space-y-6">
      <PageHeader title="Public page" subtitle={`How ${u.name} appears to athletes and parents on the public website.`} />
      <PublishPanel kind="universities" item={u} onDone={() => void mutate()} />
      <UniversityProfileEditor key={u.id} university={{ ...u, ...u.pendingChanges }} canEdit={can(user, 'universities.profile')} canFeature={false} onSaved={() => void mutate()} />
    </div>
  );
}
