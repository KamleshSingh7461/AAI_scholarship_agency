'use client';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { OPEN_REQUEST_STATUSES, SHARE_CONSENT_VERSION, shareConsentText } from '@aci/contracts';
import { apiPost, money, type ApiError } from '@aci/web-shared';
import { useApi } from '@aci/web-shared/hooks';
import { Alert, Button, Card, Checkbox, ErrorState, PageLoader } from '@aci/web-shared/ui';
import { useApplyBasics } from '@/components/apply-basics';
import { freeLimitFull, inr, limitText, useMembership, useUniversityRequests, useUsage } from '@/components/membership-promo';
import { BackLink } from '@/components/race';
import { UniversityLogo } from '@/components/university-apply';
import type { CatalogProgram, CatalogUniversity } from '@/lib/catalog';
import type { MeResponse } from '@/lib/types';

/**
 * Where every "Apply" on a university leads, from the website and from Find scholarships: the university stays chosen
 * through login and sign-up, then one short form and the application is sent.
 */
export default function UniversityApplyPage() {
  const { slug } = useParams<{ slug: string }>();
  const { data: u, error } = useApi<CatalogUniversity>(`/catalog/universities/${encodeURIComponent(slug)}`);
  const { data: programs } = useApi<{ items: CatalogProgram[] }>('/catalog/programs', { university: slug, pageSize: 50 });
  const { data: me, mutate: setMe } = useApi<MeResponse>('/athletes/me');
  const { data: requests, mutate: reloadRequests } = useUniversityRequests();
  const [sent, setSent] = useState(false);

  if (error) return <ErrorState error={error} />;
  if (!u || !programs || !me || !requests) return <PageLoader />;
  const request = requests.items.find((r) => r.universityId === u.id);
  const open = !!request && OPEN_REQUEST_STATUSES.includes(request.status);

  return (
    <div className="mx-auto max-w-2xl">
      <BackLink href="/programs">All universities</BackLink>
      <header className="mb-8 flex items-center gap-4 border-b-2 border-ink pb-6">
        <UniversityLogo u={u} />
        <div className="min-w-0">
          <p className="eyebrow text-brand-600">{open || sent ? 'Application' : 'Apply to'}</p>
          <h1 className="display mt-1 text-[clamp(1.9rem,5vw,3rem)] leading-[0.98]">{u.name}</h1>
          <p className="mt-1 text-sm text-slate-600">{[u.city, u.state].filter(Boolean).join(', ') || 'India'}</p>
        </div>
      </header>

      {open || sent ? (
        <Sent me={me} university={u.name} justNow={sent} interested={request?.status === 'INTERESTED'} />
      ) : me.profile.status === 'REJECTED' ? (
        <Alert tone="error" title="Your profile was not approved">{me.profile.reviewRemarks ?? 'Please contact us for the details.'}</Alert>
      ) : programs.items.length > 0 ? (
        <section aria-labelledby="open-here">
          <h2 id="open-here" className="text-lg font-bold">Choose a scholarship to apply for</h2>
          <ul className="mt-4 space-y-3">
            {programs.items.map((p) => (
              <li key={p.id}>
                <Link href={`/programs/${p.id}`} className="flex items-center justify-between gap-4 rounded-[6px] border-2 border-ink/15 bg-chalk p-5 transition-colors hover:border-ink">
                  <span className="min-w-0">
                    <span className="block font-semibold leading-snug">{p.name}</span>
                    <span className="mt-1 block text-sm text-slate-600">
                      {money(p.benefitsInr.totalValue, 'INR')} over {p.durationYears} years
                    </span>
                  </span>
                  <span className="arrow shrink-0" aria-hidden>→</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <ApplyForm
          u={u}
          me={me}
          onSaved={(r) => void setMe(r, { revalidate: false })}
          onSent={() => {
            setSent(true);
            void reloadRequests();
            window.scrollTo({ top: 0 });
          }}
        />
      )}
    </div>
  );
}

function ApplyForm({ u, me, onSaved, onSent }: { u: CatalogUniversity; me: MeResponse; onSaved: (r: MeResponse) => void; onSent: () => void }) {
  const basics = useApplyBasics(me, onSaved);
  const { data: m } = useMembership();
  const usage = useUsage();
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needMember, setNeedMember] = useState(false);

  if (needMember || freeLimitFull(m, usage)) {
    return (
      <Card title="You have used your free applications">
        <p className="text-slate-700">
          {m && limitText(m.limits) ? `A free account can apply to ${limitText(m.limits)}. ` : ''}Members can apply to every university. You can also withdraw an application to free a place.
        </p>
        <div className="mt-5 flex flex-wrap items-center gap-4">
          <Link href="/membership"><Button size="lg">Become a member{m ? ` · ${inr(m.price.amountInr)}/yr` : ''}</Button></Link>
          <Link href="/applications" className="font-semibold underline underline-offset-4">See my applications</Link>
        </div>
      </Card>
    );
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!basics.hasPhoto) return setError('Please add your photo');
    setBusy(true);
    try {
      await basics.save();
      await apiPost('/applications/mine/university-requests', {
        universityId: u.id,
        consent: { accepted: agree, version: SHARE_CONSENT_VERSION, guardianName: basics.minor ? basics.guardianName : undefined },
      });
      onSent();
    } catch (err) {
      const ae = err as ApiError;
      if (ae.body?.code === 'MEMBERSHIP_REQUIRED') setNeedMember(true);
      else setError(ae.message);
      setBusy(false);
    }
  };

  return (
    <>
      <p className="mb-6 text-slate-700">
        {basics.fields ? 'Fill in this short form and send it. ' : 'We have your details. '}
        Our team checks it and takes it up with the university. It is free, and it does not confirm a scholarship or a seat.
      </p>
      <Card>
        <form onSubmit={submit} className="space-y-6">
          {basics.fields}
          <Checkbox checked={agree} onChange={(e) => setAgree(e.target.checked)} required label={shareConsentText(u.name, !!basics.minor)} />
          {error && <Alert tone="error">{error}</Alert>}
          <Button type="submit" size="lg" block loading={busy}>
            Send my application <span className="arrow">→</span>
          </Button>
          <p className="text-center text-sm text-slate-600">No ID documents needed now.</p>
        </form>
      </Card>
    </>
  );
}

function Sent({ me, university, justNow, interested }: { me: MeResponse; university: string; justNow: boolean; interested: boolean }) {
  const draft = ['DRAFT', 'CHANGES_REQUESTED'].includes(me.profile.status);
  return (
    <div className="space-y-6">
      <Alert tone="success" title={interested ? `${university} is interested` : justNow ? 'Application sent' : 'You have already applied'}>
        {interested ? (draft ? 'Add your ID documents and one reference, so we can send your details.' : 'Our team will contact you with the next step.') : 'Our team will check it and message you on WhatsApp.'}
      </Alert>
      <div className="flex flex-wrap items-center gap-4">
        {interested && draft ? (
          <>
            <Link href="/onboarding"><Button size="lg">Add my documents <span className="arrow">→</span></Button></Link>
            <Link href="/applications" className="font-semibold underline underline-offset-4">My applications</Link>
          </>
        ) : (
          <>
            <Link href="/applications"><Button size="lg">See my applications <span className="arrow">→</span></Button></Link>
            <Link href="/programs" className="font-semibold underline underline-offset-4">Apply to another university</Link>
          </>
        )}
      </div>
      {!interested && draft && (
        <p className="text-sm text-slate-600">
          If the university is interested, we will ask for your ID documents and one reference.{' '}
          <Link href="/onboarding" className="font-semibold text-ink underline underline-offset-4">Add them now</Link> to be ready.
        </p>
      )}
    </div>
  );
}
