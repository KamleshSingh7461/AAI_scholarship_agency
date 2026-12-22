'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { apiPost } from '@aci/web-shared';
import { can } from '@aci/contracts';
import { useAuth } from '@aci/web-shared/auth';
import { useApi } from '@aci/web-shared/hooks';
import { Alert, Button, Card, Field, Input, PageHeader, useToast } from '@aci/web-shared/ui';
import { BackLink } from '@/components/back-link';
import type { Paged, University } from '@/lib/types';

const digits = (s: string) => s.replace(/\D/g, '');

/** Add a university: its name and place, and who signs in for it. Everything else is filled in on its own page. */
export default function NewUniversityPage() {
  const router = useRouter();
  const toast = useToast();
  const { user } = useAuth();
  const [f, setF] = useState({ name: '', city: '', state: '', website: '' });
  const [login, setLogin] = useState({ fullName: '', phone: '' });
  const [busy, setBusy] = useState(false);
  const name = f.name.trim();
  const { data: similar } = useApi<Paged<University>>(name.length >= 4 ? '/universities' : null, { q: name, pageSize: 3 });
  const mayAddLogin = can(user, 'staff.manage');
  const wantsLogin = mayAddLogin && !!(login.fullName.trim() || login.phone.trim());
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  if (!can(user, 'catalogue.edit')) return <Alert tone="warning">Ask an admin to add a university.</Alert>;

  const create = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    let u: University;
    try {
      const website = f.website.trim();
      u = await apiPost<University>('/universities', {
        name,
        city: f.city.trim() || undefined,
        state: f.state.trim() || undefined,
        website: website ? (/^https?:\/\//i.test(website) ? website : `https://${website}`) : undefined,
      });
    } catch (err) {
      toast.error((err as Error).message);
      setBusy(false);
      return;
    }
    // From here on it exists: a problem with the login must not lead to a second university.
    try {
      if (wantsLogin) await apiPost('/auth/users', { phone: login.phone, fullName: login.fullName.trim(), role: 'UNIVERSITY_REP', universityId: u.id, universityAccess: ['HEAD'] });
      toast.success(wantsLogin ? `${u.name} is added. ${login.fullName.trim()} can now sign in with ${login.phone}.` : `${u.name} is added`);
    } catch (err) {
      toast.error(`${u.name} is added, but the login was not: ${(err as Error).message}. Add it under Logins.`);
    }
    router.push(`/universities/${u.id}`);
  };

  return (
    <div className="max-w-3xl">
      <BackLink to="/universities">← Universities</BackLink>
      <PageHeader title="Add university" subtitle="Only the name is needed to start. Logo, photos and scholarships come on the next page." />
      <form onSubmit={create} className="space-y-6">
        <Card title="The university">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Full name" required className="sm:col-span-2">
              <Input aria-label="Full name" value={f.name} onChange={set('name')} required minLength={2} maxLength={200} placeholder="IES University" autoFocus />
            </Field>
            {!!similar?.items.length && !busy && (
              <Alert tone="warning" title="Is it already here?" className="sm:col-span-2">
                {similar.items.map((u) => <Link key={u.id} href={`/universities/${u.id}`} className="mr-4 font-semibold underline">{u.name}</Link>)}
              </Alert>
            )}
            <Field label="City"><Input aria-label="City" value={f.city} onChange={set('city')} maxLength={80} placeholder="Bhopal" /></Field>
            <Field label="State"><Input aria-label="State" value={f.state} onChange={set('state')} maxLength={80} placeholder="Madhya Pradesh" /></Field>
            <Field label="Website" className="sm:col-span-2"><Input aria-label="Website" value={f.website} onChange={set('website')} placeholder="www.iesuniversity.ac.in" /></Field>
          </div>
        </Card>
        {mayAddLogin && (
          <Card title="Who signs in for the university? (optional)" subtitle="Usually the registrar or director. They sign in with a code sent to this mobile and can add their own staff.">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Name" required={wantsLogin}><Input aria-label="Name of the person" value={login.fullName} onChange={(e) => setLogin({ ...login, fullName: e.target.value })} required={wantsLogin} minLength={2} /></Field>
              <Field label="Mobile number" required={wantsLogin}>
                <Input aria-label="Mobile number" value={login.phone} onChange={(e) => setLogin({ ...login, phone: e.target.value })} required={wantsLogin} placeholder="+91 98XXXXXXXX" inputMode="tel" />
              </Field>
            </div>
          </Card>
        )}
        <div className="flex gap-2">
          <Button type="submit" size="lg" loading={busy} disabled={name.length < 2 || (wantsLogin && digits(login.phone).length < 10)}>Add university</Button>
          <Link href="/universities"><Button type="button" size="lg" variant="ghost">Cancel</Button></Link>
        </div>
      </form>
    </div>
  );
}
