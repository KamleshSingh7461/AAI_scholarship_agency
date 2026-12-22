'use client';
import { can } from '@aci/contracts';
import { useAuth } from '@aci/web-shared/auth';
import { mutate, useApi } from '@aci/web-shared/hooks';
import type { Paged } from './types';

/** How many university requests wait for staff: new, being checked, and with a "yes" that still needs an application. */
export function useRequestCounts(universityId?: string) {
  const { user } = useAuth();
  const { data } = useApi<Paged<unknown>>(can(user, 'requests.manage') ? '/applications/university-requests' : null, { status: 'NEW', universityId, pageSize: 1 }, { refreshInterval: 120_000 });
  const c = data?.statusCounts ?? {};
  return { fresh: c.NEW ?? 0, checking: c.IN_REVIEW ?? 0, interested: c.INTERESTED ?? 0 };
}

/** What waits for the university itself: applications to decide and athlete requests to answer. */
export function useUniversityCounts() {
  const { user } = useAuth();
  const rep = user?.role === 'UNIVERSITY_REP';
  const { data: applications } = useApi<Paged<unknown>>(rep && can(user, 'awards.record') ? '/applications' : null, { status: 'FORWARDED_TO_UNIVERSITY', approval: 'none', pageSize: 1 }, { refreshInterval: 120_000 });
  const { data: requests } = useApi<Paged<unknown>>(rep && can(user, 'requests.answer') ? '/applications/received-requests' : null, { status: 'SENT', pageSize: 1 }, { refreshInterval: 120_000 });
  return { applications: applications?.total ?? 0, requests: requests?.total ?? 0 };
}

/** After the university decided or answered, so the menu does not keep asking for it. */
export const refreshUniversityCounts = () => mutate((k) => Array.isArray(k) && ['/applications', '/applications/received-requests'].includes(k[0]));
