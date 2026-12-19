'use client';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState, type FormEvent } from 'react';
import { useApi } from '@aci/web-shared/hooks';
import { Alert, Button, Card, PageHeader, PageLoader } from '@aci/web-shared/ui';
import { useApplyBasics } from '@/components/apply-basics';
import { safePath } from '@/lib/next';
import type { MeResponse } from '@/lib/types';

/** The short form on its own, before a scholarship application: /basics?next=/programs/… */
export default function BasicsPage() {
  return (
    <Suspense fallback={<PageLoader />}>
      <Inner />
    </Suspense>
  );
}

function Inner() {
  const next = safePath(useSearchParams().get('next')) ?? '/programs';
  const router = useRouter();
  const { data: me, mutate } = useApi<MeResponse>('/athletes/me');
  if (!me) return <PageLoader />;
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="About you" subtitle="One short form, then you can apply. ID documents come later." />
      {me.profile.status === 'REJECTED' ? (
        <Alert tone="error" title="Your profile was not approved">{me.profile.reviewRemarks ?? 'Please contact us for the details.'}</Alert>
      ) : (
        <Form me={me} onSaved={(r) => void mutate(r, { revalidate: false })} onDone={() => router.replace(next)} />
      )}
    </div>
  );
}

function Form({ me, onSaved, onDone }: { me: MeResponse; onSaved: (r: MeResponse) => void; onDone: () => void }) {
  const basics = useApplyBasics(me, onSaved);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await basics.save();
      onDone();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };
  return (
    <Card>
      <form onSubmit={submit} className="space-y-6">
        {basics.fields ?? <p className="text-slate-700">We already have everything we need.</p>}
        {error && <Alert tone="error">{error}</Alert>}
        <Button type="submit" size="lg" block loading={busy}>
          Continue <span className="arrow">→</span>
        </Button>
      </form>
    </Card>
  );
}
