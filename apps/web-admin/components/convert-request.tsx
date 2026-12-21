'use client';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { apiPost, money, toMinorUnits, type ApiError } from '@aci/web-shared';
import { can } from '@aci/contracts';
import { useAuth } from '@aci/web-shared/auth';
import { useApi } from '@aci/web-shared/hooks';
import { Button, ErrorState, Field, Input, Modal, PageLoader, Select, useToast } from '@aci/web-shared/ui';
import type { Paged } from '@/lib/types';

interface Request {
  id: string;
  athleteName: string;
  athleteCode: string;
  sport: string | null;
  universityId: string;
  universityName: string;
}

const NEW = 'NEW';

/**
 * Turns a request the university said yes to into a normal scholarship application: in a scholarship already listed, or
 * with the terms the university offered this athlete. Those are kept as a closed scholarship with one seat, so they are
 * never advertised on the website.
 */
export function ConvertModal({ r, onClose, onDone }: { r: Request; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const router = useRouter();
  const { user } = useAuth();
  const admin = can(user, 'catalogue.publish');
  const { data: programs, error } = useApi<Paged<{ id: string; name: string; academicYear: string }>>('/programs', { universityId: r.universityId, status: 'PUBLISHED', pageSize: 100 });
  const [picked, setPicked] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** Kept when the last step fails, so trying again does not make a second scholarship. */
  const [made, setMade] = useState<string | null>(null);
  const y = new Date().getFullYear() + 1;
  const [f, setF] = useState({ name: 'Sports scholarship', academicYear: `${y}-${String(y + 1).slice(2)}`, years: '3', tuition: '', cover: '50', room: '', food: '', payer: 'UNIVERSITY' });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  const none = programs?.items.length === 0;
  const choice = picked ?? (none && admin ? NEW : '');
  const perYear = Math.round((toMinorUnits(f.tuition) * Number(f.cover || 0)) / 100) + toMinorUnits(f.room) + toMinorUnits(f.food);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      let programId = choice;
      if (choice === NEW) {
        programId = made ?? '';
        if (!programId) {
          const p = await apiPost<{ id: string }>('/programs', {
            universityId: r.universityId,
            name: f.name.trim(),
            description: `Offered to ${r.athleteCode} after they applied to ${r.universityName}. Not listed on the website.`,
            scholarshipType: 'ATHLETIC',
            coverageType: Number(f.cover) >= 100 ? 'FULL' : 'PARTIAL',
            durationYears: Number(f.years),
            academicYear: f.academicYear,
            eligibleSports: r.sport ? [r.sport] : [],
            currency: 'INR',
            tuitionFullPerYear: toMinorUnits(f.tuition),
            tuitionCoverageBps: Math.round(Number(f.cover) * 100),
            roomPerYear: toMinorUnits(f.room),
            foodPerYear: toMinorUnits(f.food),
            tuitionBorneBy: 'UNIVERSITY',
            roomBorneBy: f.payer,
            foodBorneBy: f.payer,
            feeType: 'NONE',
            seatsTotal: 1,
          });
          programId = p.id;
          setMade(p.id);
        }
        await apiPost(`/programs/${programId}/close`);
      }
      const res = await apiPost<{ applicationId: string }>(`/applications/university-requests/${r.id}/convert`, { programId });
      toast.success('Application created');
      onDone();
      router.push(`/applications/${res.applicationId}`);
    } catch (err) {
      toast.error((err as ApiError).message);
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Create the scholarship application"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" form="convert-request" loading={busy} disabled={!choice || (choice === NEW && perYear <= 0)}>Create application</Button>
        </>
      }
    >
      {error ? (
        <ErrorState error={error} />
      ) : !programs ? (
        <PageLoader />
      ) : none && !admin ? (
        <p className="text-sm text-slate-700">{r.universityName} has no scholarship listed. Ask an admin to open this request and enter what the university offered.</p>
      ) : (
        <form id="convert-request" onSubmit={submit} className="space-y-4">
          {!none && (
            <Field label={`Scholarship at ${r.universityName}`} hint="It then follows the usual steps, up to the signed agreement.">
              <Select aria-label="Scholarship" value={choice} onChange={(e) => setPicked(e.target.value)}>
                <option value="">Select</option>
                {programs.items.map((p) => (
                  <option key={p.id} value={p.id}>{p.name} · {p.academicYear}</option>
                ))}
                {admin && <option value={NEW}>Other terms, only for this athlete</option>}
              </Select>
            </Field>
          )}
          {choice === NEW && (
            <fieldset disabled={busy || !!made} className="space-y-4">
              <p className="text-sm text-slate-700">Enter what {r.universityName} offered {r.athleteName}. It is for this athlete only and is not shown on the website.</p>
              <Field label="Name"><Input aria-label="Name" value={f.name} onChange={set('name')} required minLength={3} maxLength={200} /></Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Academic year"><Input aria-label="Academic year" value={f.academicYear} onChange={set('academicYear')} required pattern="\d{4}-\d{2}" placeholder="2027-28" /></Field>
                <Field label="Length of the course">
                  <Select aria-label="Length of the course" value={f.years} onChange={set('years')}>
                    {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n} year{n > 1 ? 's' : ''}</option>)}
                  </Select>
                </Field>
                <Field label="Full tuition per year (₹)"><Input aria-label="Full tuition per year" type="number" min={0} value={f.tuition} onChange={set('tuition')} required /></Field>
                <Field label="Tuition covered (%)"><Input aria-label="Tuition covered" type="number" min={0} max={100} step="0.01" value={f.cover} onChange={set('cover')} required /></Field>
                <Field label="Room per year (₹)" hint="Leave empty if not covered."><Input aria-label="Room per year" type="number" min={0} value={f.room} onChange={set('room')} /></Field>
                <Field label="Food per year (₹)" hint="Leave empty if not covered."><Input aria-label="Food per year" type="number" min={0} value={f.food} onChange={set('food')} /></Field>
              </div>
              {(Number(f.room) > 0 || Number(f.food) > 0) && (
                <Field label="Room and food paid by">
                  <Select aria-label="Room and food paid by" value={f.payer} onChange={set('payer')}>
                    <option value="UNIVERSITY">University</option>
                    <option value="COMPANY">Alumni Connect India</option>
                  </Select>
                </Field>
              )}
              <p className="text-sm font-semibold">Worth {money(perYear, 'INR')} a year, {money(perYear * Number(f.years), 'INR')} in all</p>
            </fieldset>
          )}
        </form>
      )}
    </Modal>
  );
}
