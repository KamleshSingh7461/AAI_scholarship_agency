'use client';
import { useEffect, useRef, useState } from 'react';
import { apiPost } from '@aci/web-shared';
import { Alert, Button, PageHeader, PageLoader } from '@aci/web-shared/ui';
import { COMPACT_QUERY } from '@/native-web/compact';

const profilePage = () => (window.matchMedia(COMPACT_QUERY).matches ? '/profile' : '/onboarding');

/**
 * DigiLocker sends the athlete back here (the redirect URI registered in the partner portal). The code is handed to the
 * server by the signed-in athlete, so a return link opened in somebody else's account does nothing.
 */
export default function IdentityReturnPage() {
  const ran = useRef(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;
    const q = new URLSearchParams(window.location.search);
    // The code works once; keep it out of the history and of any screenshot all the same.
    window.history.replaceState(null, '', '/identity/return');
    const code = q.get('code');
    const state = q.get('state');
    if (!code || !state) {
      setError(
        q.get('error') === 'access_denied'
          ? 'You did not share your Aadhaar. Nothing was saved. You can try again, or upload your documents instead.'
          : 'DigiLocker did not finish. Nothing was saved. Please try again.',
      );
      return;
    }
    apiPost('/athletes/me/identity/digilocker/complete', { code, state })
      .then(() => window.location.replace(profilePage()))
      .catch((e: Error) => setError(e.message));
  }, []);

  if (!error) return <PageLoader label="Checking your details with DigiLocker…" />;
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader title="Aadhaar verification" />
      <Alert tone="warning" title="We could not verify your Aadhaar">
        {error}
      </Alert>
      <Button size="lg" onClick={() => window.location.replace(profilePage())}>
        Back to my profile
      </Button>
    </div>
  );
}
