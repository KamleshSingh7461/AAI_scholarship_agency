import { useState } from 'react';
import { useAuth } from '@/auth/auth-context';
import { api } from '@/lib/api';
import { usePoll } from '@/lib/use-poll';
import { Button, Notice } from '@/ui/components';
import { useToast } from '@/ui/toast';

/** For people who check IDs: this phone needs an admin's approval first. */
export function IdCheckCard() {
  const { phone, checkPhone } = useAuth();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  // The person is waiting for this, so do not leave it to the next regular check
  usePoll(() => (phone?.phone.idChecks === 'ASKED' ? checkPhone() : undefined), 10_000);
  if (!phone?.mayCheckIds || phone.phone.idChecks === 'APPROVED') return null;
  if (phone.phone.idChecks === 'ASKED') return <Notice tone="blue" title="Waiting for approval">An admin was told that you want to check IDs on this phone.</Notice>;
  const ask = async () => {
    setBusy(true);
    try {
      await api('/auth/me/phone/id-checks', { method: 'POST' });
      await checkPhone();
      toast('Request sent');
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Notice tone="amber" title="ID checks are off on this phone" action={<Button title="Ask an admin to approve it" variant="secondary" loading={busy} onPress={ask} />}>
      ID documents and full profiles open only on approved phones. Until then, use the web portal.
    </Notice>
  );
}
