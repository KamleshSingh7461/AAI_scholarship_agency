'use client';
import { can, hasRole } from '@aci/contracts';
import { useAuth } from '@aci/web-shared/auth';
import { useApi } from '@aci/web-shared/hooks';
import { Select } from '@aci/web-shared/ui';
import type { Paged, University } from '@/lib/types';
import { useUrlState } from '@/lib/url-state';

/** Our own staff may look at one university. A university login only ever has its own, and support does not see who applied where. */
export function useMayFilterUniversity() {
  const { user } = useAuth();
  return !hasRole(user, 'UNIVERSITY_REP') && can(user, 'catalogue.read');
}

/** The chosen university, kept in the address (?university=) like the other filters. Empty for people without the filter. */
export function useUniversityFilter(): [string, (id: string) => void] {
  const may = useMayFilterUniversity();
  const [id, setId] = useUrlState('university', '');
  return [may ? id : '', setId];
}

export function UniversityFilter({ value, onChange, className = 'w-full sm:w-72' }: { value: string; onChange: (id: string) => void; className?: string }) {
  const may = useMayFilterUniversity();
  const { data } = useApi<Paged<University>>(may ? '/universities' : null, { pageSize: 100 });
  if (!may) return null;
  return (
    <Select aria-label="University" className={className} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">All universities</option>
      {/* Keeps a filter from the address visible while the names load */}
      {value && !data?.items.some((u) => u.id === value) && <option value={value}>{data ? 'Unknown university' : 'Loading…'}</option>}
      {data?.items.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
    </Select>
  );
}
