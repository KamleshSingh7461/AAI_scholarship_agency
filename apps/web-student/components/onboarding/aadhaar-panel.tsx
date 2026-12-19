'use client';
import { useState } from 'react';
import { apiPost, date, statusLabel } from '@aci/web-shared';
import { Alert, Button, Card, Field, Input, useToast } from '@aci/web-shared/ui';
import type { MeResponse } from '@/lib/types';
import { AadhaarBadge } from './apply-progress';

const FIELD: Record<string, string> = { name: 'name', dateOfBirth: 'date of birth', gender: 'gender' };

/**
 * Aadhaar verification through DigiLocker: consent and start, what differs when it does not match, or the result.
 * The consent wording is versioned on the server (CONSENT_VERSION in athlete-service): change both together.
 */
export function AadhaarPanel({ me, onSaved, onManual }: { me: MeResponse; onSaved: (r: MeResponse) => void; onManual?: () => void }) {
  const toast = useToast();
  const { profile: p, verification: v } = me;
  const id = p.identity;
  const knownMinor = me.completeness.isMinor;
  const [by, setBy] = useState<'SELF' | 'GUARDIAN' | ''>(knownMinor ? 'GUARDIAN' : '');
  const [guardian, setGuardian] = useState(p.guardianName ?? '');
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);

  if (id?.status === 'VERIFIED') {
    return (
      <Alert tone="success" title={<span className="flex flex-wrap items-center gap-2">Your account is <AadhaarBadge /></span>}>
        Checked with DigiLocker on {date(id.verifiedAt)}. {id.verifiedDateOfBirth ? 'You do not need to upload an ID, date of birth or address proof.' : `Your Aadhaar shows only the year ${id.verifiedYearOfBirth}, so please enter your full date of birth and upload a proof of it. No ID or address proof is needed.`}
      </Alert>
    );
  }
  if (id?.status === 'REJECTED') {
    return (
      <Alert tone="warning" title="Aadhaar verification was not accepted">
        {id.remarks} Please upload your documents below, or contact support.
      </Alert>
    );
  }

  const start = async () => {
    setBusy(true);
    try {
      const { url } = await apiPost<{ url: string }>('/athletes/me/identity/digilocker/start', { consent: agreed, consentBy: by, guardianName: by === 'GUARDIAN' ? guardian.trim() : undefined });
      window.location.assign(url);
    } catch (e) {
      toast.error((e as Error).message);
      setBusy(false);
    }
  };
  const accept = async () => {
    setBusy(true);
    try {
      onSaved(await apiPost<MeResponse>('/athletes/me/identity/accept'));
      toast.success('Your profile now matches your Aadhaar');
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const review = id?.status === 'REVIEW' && (
    <Alert tone="warning" title={`Your Aadhaar shows a different ${id.mismatch.map((m) => FIELD[m] ?? m).join(' and ')}`}>
      <table className="mt-2 text-left text-sm">
        <thead>
          <tr>
            <th className="pr-6 font-normal" />
            <th className="pr-6 font-semibold">Your profile</th>
            <th className="font-semibold">Aadhaar</th>
          </tr>
        </thead>
        <tbody>
          {id.mismatch.includes('name') && <Differs k="Name" a={[p.firstName, p.lastName].filter(Boolean).join(' ')} b={id.verifiedName} />}
          {id.mismatch.includes('dateOfBirth') && <Differs k="Date of birth" a={date(p.dateOfBirth)} b={id.verifiedDateOfBirth ? date(id.verifiedDateOfBirth) : `Year ${id.verifiedYearOfBirth}`} />}
          {id.mismatch.includes('gender') && <Differs k="Gender" a={statusLabel(p.gender)} b={statusLabel(id.verifiedGender)} />}
        </tbody>
      </table>
      {v.canAcceptAadhaar ? (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Button size="sm" onClick={accept} loading={busy}>Use my Aadhaar details</Button>
          <span>Pick this if your profile has a typing mistake.</span>
        </div>
      ) : (
        <p className="mt-3">Our team will check this and update your profile. Nothing you filled in has been changed.</p>
      )}
      {v.canStart && <p className="mt-2">Used someone else&apos;s Aadhaar by mistake? Verify again below with the athlete&apos;s own.</p>}
    </Alert>
  );

  if (!v.canStart) return review || null;
  const ready = agreed && !!by && (by === 'SELF' || guardian.trim().length > 1);
  return (
    <div className="space-y-4">
      {review}
      <Card title="Verify with Aadhaar" subtitle="Fastest way: about a minute, and no ID, date of birth or address documents to upload">
        <div className="space-y-5">
          <p className="max-w-2xl text-sm leading-relaxed text-slate-600">
            You sign in on DigiLocker, the Government of India&apos;s document service, and agree to share your Aadhaar. We then fill in your name, date of birth, gender and address. Keep the mobile number linked to the athlete&apos;s Aadhaar with you for the OTP.
          </p>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-slate-700">Whose Aadhaar is it?</legend>
            {!knownMinor && (
              <label className="flex items-center gap-2 text-sm">
                <input type="radio" name="consentBy" checked={by === 'SELF'} onChange={() => setBy('SELF')} /> Mine, and I am 18 or older
              </label>
            )}
            <label className="flex items-center gap-2 text-sm">
              <input type="radio" name="consentBy" checked={by === 'GUARDIAN'} onChange={() => setBy('GUARDIAN')} /> The athlete is under 18, and I am their parent or guardian
            </label>
          </fieldset>
          {by === 'GUARDIAN' && (
            <Field label="Parent or guardian's name" required className="max-w-sm">
              <Input value={guardian} onChange={(e) => setGuardian(e.target.value)} maxLength={120} autoComplete="off" />
            </Field>
          )}
          <label className="flex max-w-2xl items-start gap-2 text-sm leading-relaxed">
            <input type="checkbox" className="mt-1" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
            <span>
              I agree that Alumni Connect India may get the athlete&apos;s name, date of birth, gender and address from Aadhaar through DigiLocker, once, to verify this account and fill in this profile. The Aadhaar number, photo and document are not stored. This is optional.
            </span>
          </label>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
            <Button size="lg" onClick={start} loading={busy} disabled={!ready}>
              Continue to DigiLocker <span className="arrow">→</span>
            </Button>
            {onManual && (
              <button type="button" onClick={onManual} className="text-sm font-semibold underline underline-offset-4">
                Fill in by hand and upload documents
              </button>
            )}
          </div>
        </div>
      </Card>
    </div>
  );
}

function Differs({ k, a, b }: { k: string; a: string; b: string }) {
  return (
    <tr>
      <td className="pr-6">{k}</td>
      <td className="pr-6 font-semibold">{a}</td>
      <td className="font-semibold">{b}</td>
    </tr>
  );
}
