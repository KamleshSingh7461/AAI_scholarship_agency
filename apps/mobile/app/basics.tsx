import { type Href, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useApplyBasics } from '@/apply/apply-basics';
import type { MeResponse } from '@/lib/types';
import { StepScreen } from '@/profile/step-screen';
import { useMe } from '@/profile/use-me';
import { ErrorState, Loader, Notice } from '@/ui/components';

/** Short basics form before applying for a scholarship: `/basics?next=/apply/...`. */
export default function BasicsScreen() {
  const me = useMe();
  if (!me.data) return me.error ? <ErrorState message={me.error.message} onRetry={me.reload} /> : <Loader />;
  return <BasicsForm me={me.data} reload={me.reload} />;
}

function BasicsForm({ me, reload }: { me: MeResponse; reload: () => void }) {
  const router = useRouter();
  const { next } = useLocalSearchParams<{ next?: string }>();
  const [saved, setSaved] = useState(me);
  const basics = useApplyBasics(saved, setSaved);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (me.profile.status === 'REJECTED') {
    return (
      <StepScreen title="About you" locked>
        <Notice tone="red" title="Your profile was not approved">
          {me.profile.reviewRemarks ?? 'Please contact us for the details.'}
        </Notice>
      </StepScreen>
    );
  }

  const dest = typeof next === 'string' && next.startsWith('/') && !next.startsWith('//') ? next : '/scholarships';
  const submit = async () => {
    setError(null);
    if (!basics.hasPhoto) return setError('Please add your photo');
    setBusy(true);
    try {
      await basics.save();
      reload();
      router.dismissTo(dest as Href);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <StepScreen title="About you" locked={false} error={error} saving={busy} onSave={() => void submit()} saveLabel="Continue">
      <Notice tone="blue" title="One short form first">
        A few details about you, then you can apply. ID documents come later.
      </Notice>
      {basics.fields ?? (
        <Notice tone="green" title="We already have everything we need">
          Tap Continue to finish your application.
        </Notice>
      )}
    </StepScreen>
  );
}
