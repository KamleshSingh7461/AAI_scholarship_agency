'use client';
import { apiPost, relative, statusLabel } from '@aci/web-shared';
import { useApi } from '@aci/web-shared/hooks';
import { Badge, Button, Card, Table, Td, Th, useToast } from '@aci/web-shared/ui';

interface StaffPhone {
  id: string;
  name: string;
  platform: string;
  osVersion: string | null;
  appVersion: string;
  idChecks: 'NONE' | 'ASKED' | 'APPROVED';
  lastSeenAt: string;
  user: { id: string; fullName: string | null; roles: string[] };
  mayCheckIds: boolean;
}

/** Phones signed in to the staff app. ID documents open in the app only on a phone approved here. */
export function StaffPhones() {
  const toast = useToast();
  const { data, mutate } = useApi<StaffPhone[]>('/auth/phones');
  if (!data?.length) return null;

  const act = async (p: StaffPhone, path: string, body: object, done: string) => {
    try {
      await apiPost(`/auth/phones/${p.id}/${path}`, body);
      toast.success(done);
    } catch (e) {
      toast.error((e as Error).message);
    }
    void mutate();
  };

  return (
    <Card title="Staff phones" subtitle="Phones signed in to the staff app. Approve a phone for ID checks only if you know it belongs to this person." padded={false}>
      <Table>
        <thead>
          <tr>
            <Th>Person</Th>
            <Th>Phone</Th>
            <Th>Last used</Th>
            <Th>ID checks</Th>
            <Th />
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {data.map((p) => (
            <tr key={p.id}>
              <Td className="font-medium text-slate-900">{p.user.fullName}<span className="block text-xs text-slate-500">{p.user.roles.map(statusLabel).join(', ')}</span></Td>
              <Td>{p.name}<span className="block text-xs text-slate-500">{{ ANDROID: 'Android', IOS: 'iPhone' }[p.platform] ?? 'Browser'} {p.osVersion} · app {p.appVersion}</span></Td>
              <Td className="text-xs">{relative(p.lastSeenAt)}</Td>
              <Td>{!p.mayCheckIds ? '—' : p.idChecks === 'APPROVED' ? <Badge tone="green">Approved</Badge> : p.idChecks === 'ASKED' ? <Badge tone="amber">Asks for approval</Badge> : 'Off'}</Td>
              <Td>
                <span className="flex flex-wrap justify-end gap-1">
                  {p.mayCheckIds && p.idChecks !== 'APPROVED' && <Button size="sm" onClick={() => act(p, 'id-checks', { allow: true }, 'Phone approved')}>Approve</Button>}
                  {p.idChecks !== 'NONE' && <Button size="sm" variant="secondary" onClick={() => act(p, 'id-checks', { allow: false }, 'ID checks are off on this phone')}>{p.idChecks === 'ASKED' ? 'Refuse' : 'Turn off'}</Button>}
                  <Button size="sm" variant="ghost" onClick={() => act(p, 'sign-out', {}, 'Phone signed out')}>Sign out</Button>
                </span>
              </Td>
            </tr>
          ))}
        </tbody>
      </Table>
    </Card>
  );
}
