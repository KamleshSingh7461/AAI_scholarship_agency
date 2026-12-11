'use client';
import { useEffect, useState } from 'react';
import { Button, Field, Input, Modal } from '@aci/web-shared/ui';

export interface PayerName {
  firstName: string;
  lastName: string;
}

type Ask = (resolve: (n: PayerName | null) => void) => void;
let opener: Ask | null = null;

/**
 * Asks the athlete for their name before a payment (for the receipt, the GST invoice and the profile).
 * Resolves to null when they close the box. Needs <NamePromptHost /> on the page (it is in the app providers).
 */
export function askForName(): Promise<PayerName | null> {
  return new Promise((resolve) => (opener ? opener(resolve) : resolve(null)));
}

export function NamePromptHost() {
  const [pending, setPending] = useState<((n: PayerName | null) => void) | null>(null);
  const [firstName, setFirst] = useState('');
  const [lastName, setLast] = useState('');
  useEffect(() => {
    opener = (resolve) => {
      setFirst('');
      setLast('');
      setPending(() => resolve);
    };
    return () => {
      opener = null;
    };
  }, []);
  const done = (n: PayerName | null) => {
    pending?.(n);
    setPending(null);
  };
  const ok = firstName.trim().length > 0 && lastName.trim().length > 0;
  return (
    <Modal
      open={!!pending}
      onClose={() => done(null)}
      title="Your name"
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={() => done(null)}>Cancel</Button>
          <Button disabled={!ok} onClick={() => done({ firstName: firstName.trim(), lastName: lastName.trim() })}>Continue to payment</Button>
        </>
      }
    >
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (ok) done({ firstName: firstName.trim(), lastName: lastName.trim() });
        }}
      >
        <p className="text-sm text-slate-600">This name goes on your receipt, your GST invoice and your profile. Write it as on your ID.</p>
        <Field label="First name">
          <Input autoFocus autoComplete="given-name" maxLength={60} value={firstName} onChange={(e) => setFirst(e.target.value)} />
        </Field>
        <Field label="Last name">
          <Input autoComplete="family-name" maxLength={60} value={lastName} onChange={(e) => setLast(e.target.value)} />
        </Field>
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}
