'use client';
import { useState } from 'react';
import { apiPost } from '@aci/web-shared';
import { useAuth } from '@aci/web-shared/auth';
import { Alert, Button, Field, Input, Modal, useToast } from '@aci/web-shared/ui';

/** An email address an admin added only works for signing in once its owner has typed the code sent to it. */
export function ConfirmEmail() {
  const { user, refreshUser } = useAuth();
  const toast = useToast();
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  if (!user?.email || user.emailConfirmed !== false) return null;

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const send = () =>
    run(async () => {
      const r = await apiPost<{ challengeId: string }>('/auth/me/email/code', {});
      setCode('');
      setChallengeId(r.challengeId);
    });
  const confirm = () =>
    run(async () => {
      await apiPost('/auth/me/email/confirm', { challengeId, code });
      setChallengeId(null);
      toast.success('Email confirmed. You can now sign in with it.');
      await refreshUser();
    });

  return (
    <div className="mb-6">
      <Alert tone="info" title={`Is ${user.email} your email?`}>
        <p>Confirm it to be able to sign in with it. Until then only your mobile number works.</p>
        <Button className="mt-2" size="sm" variant="secondary" loading={busy && !challengeId} onClick={send}>Send me a code</Button>
      </Alert>
      <Modal
        open={!!challengeId}
        onClose={() => setChallengeId(null)}
        title="Confirm your email"
        footer={
          <>
            <Button variant="secondary" onClick={() => setChallengeId(null)}>Cancel</Button>
            <Button loading={busy} disabled={!/^\d{6}$/.test(code)} onClick={confirm}>Confirm</Button>
          </>
        }
      >
        <Field label={`Code sent to ${user.email}`}>
          <Input aria-label="Code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
        </Field>
      </Modal>
    </div>
  );
}
