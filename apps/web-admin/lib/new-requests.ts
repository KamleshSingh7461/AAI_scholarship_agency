'use client';
import { useAuth } from '@aci/web-shared/auth';
import { useApi } from '@aci/web-shared/hooks';
import type { Paged } from './types';

const ROLES = ['SUPER_ADMIN', 'ADMIN', 'REVIEWER'];

/** How many university requests wait for staff: new, being checked, and with a "yes" that still needs an application. */
export function useRequestCounts() {
  const { user } = useAuth();
  const { data } = useApi<Paged<unknown>>(ROLES.includes(user?.role ?? '') ? '/applications/university-requests' : null, { status: 'NEW', pageSize: 1 }, { refreshInterval: 120_000 });
  const c = data?.statusCounts ?? {};
  return { fresh: c.NEW ?? 0, checking: c.IN_REVIEW ?? 0, interested: c.INTERESTED ?? 0 };
}
