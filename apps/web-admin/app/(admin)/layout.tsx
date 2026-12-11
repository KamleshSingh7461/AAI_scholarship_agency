'use client';
import { Suspense } from 'react';
import { RequireAuth } from '@aci/web-shared/auth';
import { PageLoader } from '@aci/web-shared/ui';
import { AdminShell } from '@/components/shell';

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <RequireAuth>
      <AdminShell>
        {/* Pages keep list tabs/filters in the URL (useSearchParams), which needs a Suspense boundary. */}
        <Suspense fallback={<PageLoader />}>{children}</Suspense>
      </AdminShell>
    </RequireAuth>
  );
}
