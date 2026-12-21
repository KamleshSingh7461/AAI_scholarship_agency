'use client';
import { useState } from 'react';
import { Button, useToast } from '@aci/web-shared/ui';
import { downloadList } from '@/lib/download';

/** Downloads the list as filtered on the screen, all pages of it. */
export function DownloadList<T>({ path, query, columns, name }: { path: string; query: Record<string, string | number>; columns: Parameters<typeof downloadList<T>>[2]; name: string }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try {
      const n = await downloadList<T>(path, query, columns, `${name}-${new Date().toISOString().slice(0, 10)}.csv`);
      toast.success(`${n} row${n === 1 ? '' : 's'} downloaded`);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return <Button variant="secondary" loading={busy} onClick={run}>Download for Excel</Button>;
}
