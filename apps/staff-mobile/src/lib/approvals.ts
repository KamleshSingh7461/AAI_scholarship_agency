import { can, hasRole } from '@aci/contracts';
import { useAuth } from '@/auth/auth-context';
import type { Scholarship, University } from './catalogue';
import type { Page } from './types';
import { useApi } from './use-api';

export interface WaitingRefund {
  id: string;
  refundNo: string;
  amount: number;
  reason: string;
  createdAt: string;
  requestedById: string | null;
  requestedBy: string | null;
  orderNo: string;
  currency: string;
  paid: number;
  refunded: number;
  description: string;
  customer: string | null;
}

/** Everything that waits for a second person and that this person may decide. */
export function useApprovals() {
  const { user } = useAuth();
  const publish = can(user, 'catalogue.publish');
  const universities = useApi<Page<University>>(publish ? '/universities' : null, { waiting: 'true', pageSize: 100 });
  const programs = useApi<Page<Scholarship>>(publish ? '/programs' : null, { waiting: 'true', pageSize: 100 });
  const refunds = useApi<WaitingRefund[]>(can(user, 'payments.refund') ? '/payments/refunds/waiting' : null);
  const mine = (preparedBy: (string | null)[]) => hasRole(user, 'SUPER_ADMIN') || !preparedBy.includes(user!.id);
  const all = [universities, programs, refunds];
  return {
    universities: universities.data?.items ?? [],
    programs: programs.data?.items ?? [],
    refunds: refunds.data ?? [],
    /** Without what this person prepared: that waits for somebody else */
    count: [...(universities.data?.items ?? []), ...(programs.data?.items ?? [])].filter((x) => mine(x.preparedByIds)).length + (refunds.data ?? []).filter((r) => mine([r.requestedById])).length,
    loading: all.some((x) => x.loading && !x.data && !x.error),
    error: all.find((x) => x.error)?.error ?? null,
    reload: () => Promise.all(all.map((x) => x.reload())),
  };
}
