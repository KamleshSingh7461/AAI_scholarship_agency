'use client';
import { useState } from 'react';
import { apiPost, type ApiError } from '@aci/web-shared';
import { useApi } from '@aci/web-shared/hooks';
import { Alert, Button, Card, Field, Input, Select, useToast } from '@aci/web-shared/ui';
import { AgencyConsentSection, type ConsentTerms } from '@/components/agency-consent';
import type { Application } from '@/lib/types';

type Terms = ConsentTerms & { courses: string[]; preferredCourse: string | null };

/**
 * After "Apply here" our team made this application in a scholarship the university offers. The short form never asked
 * for a course or the admin fee terms, so the athlete gives both here before it goes to the university.
 */
export function ConfirmApplication({ a, onDone }: { a: Application; onDone: () => void }) {
  const toast = useToast();
  const { data: terms, error, mutate } = useApi<Terms>(`/applications/mine/${a.id}/confirm`);
  const [course, setCourse] = useState<string | null>(null);
  const [feeAgree, setFeeAgree] = useState(false);
  const [infoAgree, setInfoAgree] = useState(false);
  const [guardianName, setGuardianName] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const chosen = course ?? (terms?.courses.length ? '' : (terms?.preferredCourse ?? ''));
  const guardian = guardianName ?? terms?.guardianName ?? '';
  const ready = !!terms && chosen.trim().length >= 2 && feeAgree && infoAgree && (!terms.requiresGuardian || guardian.trim().length >= 2);

  const send = async () => {
    if (!terms) return;
    setBusy(true);
    setErr(null);
    try {
      await apiPost(`/applications/mine/${a.id}/confirm`, {
        preferredCourse: chosen.trim(),
        consent: { version: terms.version, accepted: true, guardianName: terms.requiresGuardian ? guardian.trim() : undefined },
      });
      toast.success('Thank you. Our team now sends your application to the university.');
      onDone();
    } catch (e) {
      const ae = e as ApiError;
      if (ae.body?.code === 'CONSENT_OUTDATED') {
        setFeeAgree(false);
        void mutate();
      }
      setErr(ae.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="mb-8" title="Confirm your application" subtitle={`${a.universityName} offers you a place in this scholarship. Before our team sends your application, choose your course and accept the fee terms.`}>
      <div className="max-w-xl space-y-5">
        {terms && terms.courses.length > 0 ? (
          <Field label="Course" required>
            <Select aria-label="Course" value={chosen} onChange={(e) => setCourse(e.target.value)}>
              <option value="">Select</option>
              {terms.courses.map((c) => <option key={c}>{c}</option>)}
            </Select>
          </Field>
        ) : (
          <Field label="Course you want" required hint="For example B.P.Ed. or B.Com.">
            <Input aria-label="Course you want" value={chosen} onChange={(e) => setCourse(e.target.value)} maxLength={200} />
          </Field>
        )}
        <AgencyConsentSection
          terms={terms}
          loadError={!!error}
          feeAgree={feeAgree}
          onFeeAgree={setFeeAgree}
          guardian={guardian}
          onGuardian={setGuardianName}
          infoAgree={infoAgree}
          onInfoAgree={setInfoAgree}
        />
        {err && <Alert tone="error">{err}</Alert>}
        <Button size="lg" disabled={!ready} loading={busy} onClick={send}>
          Confirm application <span className="arrow">→</span>
        </Button>
      </div>
    </Card>
  );
}
