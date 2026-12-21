import { can } from '@aci/contracts';
import { useAuth } from '@/auth/auth-context';
import type { Page } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { usePoll } from '@/lib/use-poll';

/** What waits for this person, for the numbers on the tabs. Nothing for somebody who may not decide it. */
export function useWaiting() {
  const { user } = useAuth();
  const applications = useApi<Page<unknown>>(can(user, 'awards.record') ? '/applications' : null, { status: 'FORWARDED_TO_UNIVERSITY', approval: 'none', pageSize: 1 });
  const requests = useApi<Page<unknown>>(can(user, 'requests.answer') ? '/applications/received-requests' : null, { status: 'SENT', pageSize: 1 });
  usePoll(() => Promise.all([applications.reload(), requests.reload()]), 60_000);
  return { applications: applications.data?.total, requests: requests.data?.total };
}
