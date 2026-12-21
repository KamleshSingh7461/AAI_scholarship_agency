'use client';
import { useState } from 'react';
import { apiPatch, apiPost, date, dateTime, DOC_LABEL, openDocument, statusLabel } from '@aci/web-shared';
import { useApi } from '@aci/web-shared/hooks';
import { ActivityCard, useActivity } from '@/components/document-review';
import { Alert, Badge, Button, Card, Field, Modal, PageLoader, ProfilePhoto, Select, StatusBadge, Textarea, useToast } from '@aci/web-shared/ui';

interface Dossier {
  profile: {
    id: string;
    athleteCode: string;
    status: string;
    updatedAt: string;
    firstName: string;
    lastName: string | null;
    dateOfBirth: string;
    gender: string;
    nationality: string;
    email: string;
    phone: string;
    whatsappNumber: string;
    addressLine: string;
    city: string;
    state: string | null;
    zipCode: string | null;
    country: string;
    guardianName: string | null;
    /** False for a university before the scholarship is awarded: no phone, email, address or contacts */
    contactsShared?: boolean;
    guardianRelation: string | null;
    guardianPhone: string | null;
    reviewRemarks: string | null;
    profilePhotoDocumentId: string | null;
    academics: { level: string; institutionName: string; boardOrUniversity: string | null; stream: string | null; degree: string | null; yearOfPassing: number | null; scoreType: string | null; scoreValue: string | null }[];
    sports: Record<string, any> | null;
    documents: { id: string; type: string; documentId: string; verificationStatus: string; remarks: string | null }[];
    identity: {
      status: 'VERIFIED' | 'REVIEW' | 'REJECTED';
      verifiedName: string;
      verifiedDateOfBirth: string | null;
      verifiedYearOfBirth: number;
      verifiedGender: string | null;
      mismatch: string[];
      verifiedAt: string | null;
      consentBy: string;
      consentGuardianName: string | null;
      decidedAt: string | null;
      remarks: string | null;
    } | null;
    references: { position: number; name: string; designation: string; organization: string; relationship: string | null; phone: string; email: string | null }[];
  };
  completeness: { missing: string[]; isMinor: boolean };
}

function KV({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="eyebrow text-[0.6rem] text-slate-500">{k}</dt>
      <dd className="mt-0.5 text-sm font-medium text-slate-900 [overflow-wrap:anywhere]">{v || '—'}</dd>
    </div>
  );
}

function Medals({ gold = 0, silver = 0, bronze = 0 }: { gold?: number; silver?: number; bronze?: number }) {
  const items: [string, number, string][] = [
    ['Gold', gold, '#c9a227'],
    ['Silver', silver, '#a7a9ac'],
    ['Bronze', bronze, '#b07142'],
  ];
  return (
    <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1">
      {items.map(([label, n, color]) => (
        <span key={label} className="inline-flex items-center gap-1.5" title={label}>
          <span className="size-3 rounded-full shadow-[inset_0_-2px_0_rgb(0_0_0/0.2)]" style={{ background: color }} aria-hidden />
          <span className="tabular-nums">{n}</span>
          <span className="sr-only">{label}</span>
        </span>
      ))}
    </span>
  );
}

function Compare({ value, profile, differs }: { value: string; profile: string; differs: boolean }) {
  return (
    <>
      {value || '—'}
      {differs && <span className="block text-xs font-semibold text-red-700">Profile says: {profile || '—'}</span>}
    </>
  );
}

/** Full athlete profile with inline document verification and profile review (staff). */
export function AthleteDossier({ profileId, canReview }: { profileId: string; canReview: boolean }) {
  const toast = useToast();
  const { data, mutate } = useApi<Dossier>(`/athletes/${profileId}`);
  const { data: activity, mutate: reloadActivity } = useActivity(profileId, canReview);
  const [review, setReview] = useState<{ decision: string; remarks: string } | null>(null);
  const [idCheck, setIdCheck] = useState<{ decision: 'APPROVE' | 'REJECT' | 'RESET'; remarks: string } | null>(null);
  const [rejectDoc, setRejectDoc] = useState<{ id: string; documentId: string; remarks: string } | null>(null);

  if (!data) return <PageLoader />;
  const p = data.profile;
  const s = p.sports ?? {};
  const id = p.identity;
  const fullName = [p.firstName, p.lastName].filter(Boolean).join(' ');

  /** `documentId` is the file on this page: the server refuses when the athlete has replaced it, or when you have not opened it. */
  const verifyDoc = async (d: { id: string; documentId: string }, verificationStatus: string, remarks?: string) => {
    try {
      await apiPatch(`/athletes/${p.id}/documents/${d.id}`, { verificationStatus, documentId: d.documentId, remarks });
      void reloadActivity();
    } catch (e) {
      toast.error((e as Error).message);
    }
    void mutate();
  };

  /** The decision that stands and the last time staff opened it, for the line under each document. */
  const trail = (type: string) => {
    const mine = (activity?.items ?? []).filter((a) => a.documentType === type);
    const status = p.documents.find((d) => d.type === type)?.verificationStatus;
    const decided = status !== 'PENDING' ? mine.find((a) => a.action === `DOCUMENT_${status}`) : undefined;
    return [decided, mine.find((a) => a.action === 'OPENED')].filter((x): x is NonNullable<typeof x> => !!x);
  };

  const submitReview = async () => {
    if (!review) return;
    try {
      await apiPost(`/athletes/${p.id}/review`, { decision: review.decision, remarks: review.remarks || undefined, version: p.updatedAt });
      toast.success(`Profile ${statusLabel(review.decision).toLowerCase()}`);
      void reloadActivity();
    } catch (e) {
      toast.error((e as Error).message);
    }
    // Also after a refusal: the profile may have changed since this page was opened, so look again.
    setReview(null);
    void mutate();
  };

  const decideIdentity = async () => {
    if (!idCheck) return;
    try {
      await apiPost(`/athletes/${p.id}/identity/decision`, { decision: idCheck.decision, remarks: idCheck.remarks.trim() || undefined });
      toast.success('Aadhaar check updated');
      setIdCheck(null);
      void mutate();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  return (
    <div className="space-y-6">
      <Card
        title={
          <span className="flex items-center gap-3">
            <ProfilePhoto documentId={p.profilePhotoDocumentId} name={fullName} size={48} />
            <span className="flex flex-wrap items-center gap-2">
              Athlete profile · {p.athleteCode} <StatusBadge status={p.status} />
              {id?.status === 'VERIFIED' && <Badge tone="green" dot>Aadhaar verified</Badge>}
            </span>
          </span>
        }
        actions={
          canReview &&
          ['SUBMITTED', 'CHANGES_REQUESTED', 'VERIFIED'].includes(p.status) && (
            <>
              <Button size="sm" variant="secondary" onClick={() => setReview({ decision: 'CHANGES_REQUESTED', remarks: '' })}>Request changes</Button>
              {p.status !== 'VERIFIED' && (
                <Button size="sm" variant="success" onClick={() => setReview({ decision: 'VERIFIED', remarks: '' })}>Verify profile</Button>
              )}
            </>
          )
        }
      >
        {data.completeness.missing.length > 0 && <Alert tone="warning" className="mb-4">Incomplete: {data.completeness.missing.join(' · ')}</Alert>}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <dl className="grid grid-cols-2 gap-3">
            <KV k="Name" v={fullName} />
            <KV k="Date of birth" v={`${date(p.dateOfBirth)}${data.completeness.isMinor ? ' (minor)' : ''}`} />
            <KV k="Gender" v={statusLabel(p.gender)} />
            <KV k="Nationality" v={p.nationality} />
            {p.contactsShared === false ? (
              <>
                <KV k="City" v={[p.city, p.state].filter(Boolean).join(', ')} />
                {p.guardianName && <KV k="Guardian" v={`${p.guardianName} (${p.guardianRelation ?? ''})`} />}
                <KV k="Contact" v="Through Alumni Connect India until the scholarship is awarded" />
              </>
            ) : (
              <>
                <KV k="Phone" v={p.phone} />
                <KV k="WhatsApp" v={p.whatsappNumber} />
                <KV k="Email" v={p.email} />
                <KV k="Address" v={[p.addressLine, p.city, p.state, p.zipCode, p.country].filter(Boolean).join(', ')} />
                {p.guardianName && <KV k="Guardian" v={`${p.guardianName} (${p.guardianRelation ?? ''}) ${p.guardianPhone ?? ''}`} />}
              </>
            )}
          </dl>
          <dl className="grid grid-cols-2 gap-3">
            <KV k="Primary sport" v={s.primarySport} />
            <KV k="Club / academy" v={s.currentClub} />
            <KV k="Coach" v={s.coachName ? `${s.coachName} ${s.coachContact ?? ''}` : ''} />
            <KV k="Training" v={s.yearsOfTraining ? `${s.yearsOfTraining} yrs` : ''} />
            <KV k="Height / weight" v={s.heightCm ? `${s.heightCm} cm / ${s.weightKg} kg` : ''} />
            <KV k="Fitness" v={statusLabel(s.fitnessLevel)} />
            <KV k="Ranking" v={s.rankingLevel ? `${statusLabel(s.rankingLevel)} #${s.rankingValue ?? ''} (${s.ageGroup ?? ''})` : ''} />
            <KV k="Medal inventory till date" v={<Medals gold={s.medalsGold} silver={s.medalsSilver} bronze={s.medalsBronze} />} />
            <KV k="Best performance" v={s.bestPerformance} />
            <KV k="International" v={s.internationalParticipation ? s.internationalDetails ?? 'Yes' : 'No'} />
            <KV k="Injuries" v={s.previousInjuries ? `${s.injuryDetails} — ${s.recoveryStatus ?? ''}` : 'None declared'} />
          </dl>
          <div className="space-y-3 text-sm">
            {p.academics.map((a) => (
              <div key={a.level}>
                <p className="text-xs text-slate-500">{statusLabel(a.level)}</p>
                <p className="font-medium text-slate-900">{a.institutionName}</p>
                <p className="text-xs text-slate-500">
                  {[a.boardOrUniversity, a.stream, a.degree, a.yearOfPassing, a.scoreValue && `${a.scoreValue} ${a.scoreType?.toLowerCase()}`].filter(Boolean).join(' · ')}
                </p>
              </div>
            ))}
            {p.references.map((r) => (
              <div key={r.position}>
                <p className="text-xs text-slate-500">Reference {r.position}</p>
                <p className="font-medium text-slate-900">
                  {r.name} · {statusLabel(r.designation)}
                </p>
                <p className="text-xs text-slate-500">
                  {r.organization}{r.phone ? ` · ${r.phone}` : ''} {r.email}
                </p>
              </div>
            ))}
          </div>
        </div>
        {p.reviewRemarks && <p className="mt-4 text-xs text-slate-500">Last review remarks: {p.reviewRemarks}</p>}
      </Card>

      {id && (
        <Card
          title={
            <span className="flex flex-wrap items-center gap-2">
              Aadhaar check (DigiLocker){' '}
              <Badge tone={id.status === 'VERIFIED' ? 'green' : id.status === 'REVIEW' ? 'amber' : 'red'} dot>
                {id.status === 'VERIFIED' ? 'Verified' : id.status === 'REVIEW' ? 'Needs a decision' : 'Rejected'}
              </Badge>
            </span>
          }
          actions={
            canReview && (
              <>
                {id.status === 'REVIEW' && <Button size="sm" variant="success" onClick={() => setIdCheck({ decision: 'APPROVE', remarks: '' })}>Use Aadhaar details</Button>}
                {id.status !== 'REJECTED' && <Button size="sm" variant="secondary" onClick={() => setIdCheck({ decision: 'REJECT', remarks: '' })}>Reject</Button>}
                <Button size="sm" variant="ghost" onClick={() => setIdCheck({ decision: 'RESET', remarks: '' })}>Let the athlete verify again</Button>
              </>
            )
          }
        >
          {id.status === 'REVIEW' && (
            <Alert tone="warning" className="mb-4" title="Aadhaar and the profile do not match">
              Check the documents, or call the athlete, before you decide. Nothing in the profile has been changed.
            </Alert>
          )}
          <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <KV k="Name on Aadhaar" v={<Compare value={id.verifiedName} profile={fullName} differs={id.mismatch.includes('name')} />} />
            <KV k="Date of birth" v={<Compare value={id.verifiedDateOfBirth ? date(id.verifiedDateOfBirth) : `Year ${id.verifiedYearOfBirth} only`} profile={date(p.dateOfBirth)} differs={id.mismatch.includes('dateOfBirth')} />} />
            <KV k="Gender" v={<Compare value={statusLabel(id.verifiedGender)} profile={statusLabel(p.gender)} differs={id.mismatch.includes('gender')} />} />
            <KV k="Agreed by" v={id.consentBy === 'GUARDIAN' ? `Parent or guardian: ${id.consentGuardianName ?? ''}` : 'The athlete'} />
          </dl>
          <p className="mt-4 text-xs text-slate-500">
            {id.verifiedAt && `Verified ${date(id.verifiedAt)}. `}
            {id.remarks && `Remarks: ${id.remarks}. `}
            The Aadhaar number and document are never stored. A verified Aadhaar replaces the ID, {id.verifiedDateOfBirth ? 'date of birth and address documents' : 'and address documents, but not the date of birth proof: this one shows only the year'}.
          </p>
        </Card>
      )}

      <Card title={`Documents · ${p.documents.filter((d) => d.verificationStatus === 'VERIFIED').length} of ${p.documents.length} verified`} subtitle={canReview ? 'Open each document yourself, then verify it. All mandatory documents must be verified before the profile can be verified.' : undefined} padded={false}>
        {canReview && p.status === 'SUBMITTED' && p.documents.some((d) => d.verificationStatus === 'REJECTED') && (
          <div className="px-5 pt-4">
            <Alert tone="warning" title="The athlete cannot upload again yet">
              A document is rejected, but the profile is still locked. When you have checked everything, press “Request changes” so the athlete can upload it again.
            </Alert>
          </div>
        )}
        <ul className="divide-y divide-slate-100">
          {p.documents.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-slate-900">{DOC_LABEL[d.type] ?? d.type}</p>
                {d.remarks && <p className="text-xs text-red-600">{d.remarks}</p>}
                {trail(d.type).map((t) => (
                  <p key={t.action} className="text-xs text-slate-500">
                    {t.action === 'OPENED' ? 'Last opened' : d.verificationStatus === 'REJECTED' ? 'Rejected' : 'Verified'} by {t.by ?? 'staff'}, {dateTime(t.at)}
                  </p>
                ))}
              </div>
              <StatusBadge status={d.verificationStatus} label={d.verificationStatus === 'REJECTED' ? 'Rejected' : undefined} />
              <Button size="sm" variant="secondary" onClick={() => void openDocument(d.documentId).then(() => reloadActivity()).catch((e: Error) => toast.error(e.message))}>
                Open
              </Button>
              {canReview && (
                <>
                  <Button size="sm" variant="success" onClick={() => verifyDoc(d, 'VERIFIED')} disabled={d.verificationStatus === 'VERIFIED'}>
                    Verify
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setRejectDoc({ id: d.id, documentId: d.documentId, remarks: '' })}>
                    Reject
                  </Button>
                </>
              )}
            </li>
          ))}
          {p.documents.length === 0 && <li className="px-5 py-4 text-sm text-slate-500">No documents uploaded.</li>}
        </ul>
      </Card>

      {canReview && <ActivityCard items={activity?.items} />}

      <Modal
        open={!!idCheck}
        onClose={() => setIdCheck(null)}
        title={idCheck?.decision === 'APPROVE' ? 'Use the Aadhaar details' : idCheck?.decision === 'REJECT' ? 'Reject the Aadhaar check' : 'Let the athlete verify again'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setIdCheck(null)}>Cancel</Button>
            <Button variant={idCheck?.decision === 'REJECT' ? 'danger' : undefined} disabled={idCheck?.decision !== 'APPROVE' && !idCheck?.remarks.trim()} onClick={decideIdentity}>Confirm</Button>
          </>
        }
      >
        {idCheck && (
          <div className="space-y-4 text-sm">
            <p>
              {idCheck.decision === 'APPROVE'
                ? 'The name, date of birth and gender in the profile are changed to what Aadhaar shows, and the account is marked Aadhaar verified. The old values stay in the audit log.'
                : idCheck.decision === 'REJECT'
                  ? 'The athlete must upload the ID, date of birth and address documents instead, and cannot use DigiLocker again. A submitted profile goes back to the athlete if those are missing.'
                  : 'This check is removed and the athlete can verify again, for example after using the wrong Aadhaar. A submitted profile goes back to the athlete if documents are missing.'}
            </p>
            <Field label={idCheck.decision === 'APPROVE' ? 'Remarks (optional)' : 'Reason (the athlete may see this)'}>
              <Textarea value={idCheck.remarks} onChange={(e) => setIdCheck({ ...idCheck, remarks: e.target.value })} maxLength={500} />
            </Field>
          </div>
        )}
      </Modal>
      <Modal
        open={!!review}
        onClose={() => setReview(null)}
        title={review?.decision === 'VERIFIED' ? 'Verify profile' : 'Request changes'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setReview(null)}>Cancel</Button>
            <Button onClick={submitReview}>Confirm</Button>
          </>
        }
      >
        {review && (
          <div className="space-y-4">
            <Field label="Decision">
              <Select value={review.decision} onChange={(e) => setReview({ ...review, decision: e.target.value })}>
                <option value="VERIFIED">Verified</option>
                <option value="CHANGES_REQUESTED">Changes requested (unlocks the profile for the athlete)</option>
                <option value="REJECTED">Rejected</option>
              </Select>
            </Field>
            <Field label="Remarks (sent to the athlete)">
              <Textarea value={review.remarks} onChange={(e) => setReview({ ...review, remarks: e.target.value })} />
            </Field>
          </div>
        )}
      </Modal>
      <Modal
        open={!!rejectDoc}
        onClose={() => setRejectDoc(null)}
        title="Reject document"
        footer={
          <>
            <Button variant="secondary" onClick={() => setRejectDoc(null)}>Cancel</Button>
            <Button variant="danger" disabled={!rejectDoc?.remarks} onClick={() => rejectDoc && verifyDoc(rejectDoc, 'REJECTED', rejectDoc.remarks).then(() => setRejectDoc(null))}>
              Reject
            </Button>
          </>
        }
      >
        <Field label="Why? (the athlete sees this)">
          <Textarea value={rejectDoc?.remarks ?? ''} onChange={(e) => setRejectDoc(rejectDoc && { ...rejectDoc, remarks: e.target.value })} placeholder="Blurry / expired / name mismatch…" />
        </Field>
      </Modal>
    </div>
  );
}
