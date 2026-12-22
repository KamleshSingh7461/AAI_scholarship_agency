import { useState } from 'react';
import { api } from '@/lib/api';
import { confirm } from '@/lib/confirm';
import { ago } from '@/lib/format';
import { Button } from './components';
import { Text } from './text';
import { colors, space } from './theme';
import { useToast } from './toast';

/** Sends the athlete the reminder on WhatsApp, after a question, and shows when the last one went out. */
export function RemindButton({ path, name, last, onDone }: { path: string; name: string; last?: string | null; onDone: () => Promise<unknown> }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const send = async () => {
    if (!(await confirm('Send a reminder?', `${name} gets a WhatsApp message about what is still open.${last ? ` The last one went out ${ago(last)}.` : ''}`, 'Send'))) return;
    setBusy(true);
    try {
      await api(path, { method: 'POST' });
      toast('Reminder sent on WhatsApp');
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      await onDone();
      setBusy(false);
    }
  };
  return (
    <>
      <Button title="Send a reminder on WhatsApp" icon="logo-whatsapp" variant="secondary" loading={busy} style={{ marginTop: space.md }} onPress={() => void send()} />
      {last ? <Text style={{ fontSize: 13, color: colors.slate500, marginTop: 6 }}>Last reminder {ago(last)}</Text> : null}
    </>
  );
}
