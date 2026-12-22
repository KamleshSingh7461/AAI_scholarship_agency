'use client';
import { useRef, useState, type ReactNode } from 'react';
import { apiPatch, uploadFile } from '@aci/web-shared';
import { Button, Card, Checkbox, Field, Input, Textarea, useToast } from '@aci/web-shared/ui';
import { MoreOptions } from '@/components/more-options';
import type { University } from '@/lib/types';

const PUBLIC_SITE = process.env.NEXT_PUBLIC_PUBLIC_SITE_URL ?? '';
const SOCIAL = ['instagram', 'facebook', 'youtube', 'linkedin', 'x'] as const;
const IMAGE_TYPES = 'image/jpeg,image/png,image/webp';

/** Uploads an image as public university media and returns the URL to store. */
async function uploadImage(file: File): Promise<string> {
  if (!IMAGE_TYPES.split(',').includes(file.type)) throw new Error('Use a JPG, PNG or WebP image');
  const doc = await uploadFile(file, { category: 'UNIVERSITY_MEDIA', subType: 'IMAGE' });
  return `/api/v1/media/${doc.id}`;
}

const lines = (v: string) => v.split('\n').map((s) => s.trim()).filter(Boolean);

function ImagePicker({ label, hint, value, onChange, aspect }: { label: string; hint: string; value: string | null; onChange: (url: string | null) => void; aspect: string }) {
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const pick = async (f: File | undefined) => {
    if (!f) return;
    setBusy(true);
    try {
      onChange(await uploadImage(f));
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  };
  return (
    <div>
      <p className="text-sm font-medium text-slate-700">{label}</p>
      <div className={`mt-2 flex items-center justify-center overflow-hidden rounded-xl border border-dashed border-slate-300 bg-slate-50 ${aspect}`}>
        {value ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={value} alt={label} className="h-full w-full object-contain" />
        ) : (
          <span className="px-4 text-center text-xs text-slate-400">{hint}</span>
        )}
      </div>
      <div className="mt-2 flex gap-2">
        <input ref={input} type="file" accept={IMAGE_TYPES} className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
        <Button size="sm" variant="secondary" loading={busy} onClick={() => input.current?.click()}>
          {value ? 'Replace' : 'Upload'}
        </Button>
        {value && (
          <Button size="sm" variant="ghost" onClick={() => onChange(null)}>
            Remove
          </Button>
        )}
      </div>
    </div>
  );
}

/** One part of the closed section */
function Part({ title, children, plain }: { title: string; children: ReactNode; plain?: boolean }) {
  return (
    <section>
      <h4 className="mb-3 text-sm font-semibold text-slate-900">{title}</h4>
      {plain ? children : <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">{children}</div>}
    </section>
  );
}

/**
 * Public profile editor: logo, cover, gallery and details shown on the public university page.
 * Used by admins (any university) and by the university's own login (its own university only).
 */
export function UniversityProfileEditor({ university, canEdit, canFeature, onSaved }: { university: University; canEdit: boolean; canFeature: boolean; onSaved: () => void }) {
  const toast = useToast();
  const galleryInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [uploadingGallery, setUploadingGallery] = useState(false);
  const [f, setF] = useState(() => ({
    tagline: university.tagline ?? '',
    description: university.description ?? '',
    city: university.city ?? '',
    state: university.state ?? '',
    address: university.address ?? '',
    website: university.website ?? '',
    establishedYear: university.establishedYear ? String(university.establishedYear) : '',
    accreditations: university.accreditations ?? '',
    publicEmail: university.publicEmail ?? '',
    publicPhone: university.publicPhone ?? '',
    highlights: (university.highlights ?? []).join('\n'),
    facilities: (university.facilities ?? []).join('\n'),
    sportsOffered: (university.sportsOffered ?? []).join('\n'),
    logoUrl: university.logoUrl ?? null,
    coverImageUrl: university.coverImageUrl ?? null,
    galleryUrls: university.galleryUrls ?? [],
    socialLinks: { ...(university.socialLinks ?? {}) } as Record<string, string>,
    featured: university.featured ?? false,
  }));
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  const addGallery = async (files: FileList | null) => {
    if (!files?.length) return;
    setUploadingGallery(true);
    try {
      const room = 12 - f.galleryUrls.length;
      const urls: string[] = [];
      for (const file of Array.from(files).slice(0, room)) urls.push(await uploadImage(file));
      setF((cur) => ({ ...cur, galleryUrls: [...cur.galleryUrls, ...urls] }));
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setUploadingGallery(false);
      if (galleryInput.current) galleryInput.current.value = '';
    }
  };

  const save = async () => {
    setBusy(true);
    try {
      // An emptied field or removed image is sent as null so it is cleared on the public page (undefined would leave the old value).
      const opt = (v: string) => (v.trim() ? v.trim() : null);
      const social = Object.fromEntries(Object.entries(f.socialLinks).filter(([, v]) => v?.trim()).map(([k, v]) => [k, v.trim()]));
      const saved = await apiPatch<University>(`/universities/${university.id}/profile`, {
        tagline: opt(f.tagline),
        description: opt(f.description),
        city: opt(f.city),
        state: opt(f.state),
        address: opt(f.address),
        website: opt(f.website),
        establishedYear: f.establishedYear ? Number(f.establishedYear) : null,
        accreditations: opt(f.accreditations),
        publicEmail: opt(f.publicEmail),
        publicPhone: opt(f.publicPhone),
        highlights: lines(f.highlights),
        facilities: lines(f.facilities),
        sportsOffered: lines(f.sportsOffered),
        logoUrl: f.logoUrl,
        coverImageUrl: f.coverImageUrl,
        galleryUrls: f.galleryUrls,
        socialLinks: social,
      });
      if (canFeature && f.featured !== (university.featured ?? false)) await apiPatch(`/universities/${university.id}`, { featured: f.featured });
      toast.success(saved.pendingChanges ? 'Saved. The public page changes once a second person approves it.' : 'Saved');
      onSaved();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const extra = [f.establishedYear, f.accreditations, f.highlights, f.facilities, f.galleryUrls.length, f.publicEmail, f.publicPhone, f.address, ...SOCIAL.map((k) => f.socialLinks[k])].filter(Boolean).length;

  return (
    <div className="space-y-6">
      <Card
        title="Logo and cover"
        subtitle="The first thing athletes see in the list of universities."
        actions={
          PUBLIC_SITE && university.slug ? (
            <a className="text-sm font-semibold text-brand-700 hover:underline" href={`${PUBLIC_SITE}/universities/${university.slug}`} target="_blank" rel="noreferrer">
              View public page ↗
            </a>
          ) : null
        }
      >
        <div className="grid grid-cols-1 gap-6 md:grid-cols-[14rem_minmax(0,1fr)]">
          <ImagePicker label="Logo" hint="Square, at least 400×400" value={f.logoUrl} onChange={(v) => setF({ ...f, logoUrl: v })} aspect="aspect-square" />
          <ImagePicker label="Cover photo" hint="Wide campus photo, at least 1600×600" value={f.coverImageUrl} onChange={(v) => setF({ ...f, coverImageUrl: v })} aspect="aspect-[8/3]" />
        </div>
        <Field label="Tagline" hint="One line under the name, e.g. “Where champions study”" className="mt-6">
          <Input value={f.tagline} onChange={set('tagline')} maxLength={160} />
        </Field>
      </Card>

      <Card title="About the university" subtitle="Athletes and parents read this before they apply.">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Description" hint="Three or four sentences: what you teach, your sports, life on campus." className="sm:col-span-2">
            <Textarea aria-label="Description" rows={5} value={f.description} onChange={set('description')} maxLength={4000} />
          </Field>
          <Field label="City"><Input aria-label="City" value={f.city} onChange={set('city')} maxLength={80} /></Field>
          <Field label="State"><Input aria-label="State" value={f.state} onChange={set('state')} maxLength={80} /></Field>
          <Field label="Sports offered" hint="One per line"><Textarea aria-label="Sports offered" rows={4} value={f.sportsOffered} onChange={set('sportsOffered')} /></Field>
          <Field label="Website"><Input aria-label="Website" value={f.website} onChange={set('website')} placeholder="https://" /></Field>
        </div>
      </Card>

      <MoreOptions title="More details" hint="Photos, facilities, admissions contact and social links. A fuller page helps athletes choose you." filled={extra}>
        <div className="space-y-8">
          <Part title="Facts">
            <Field label="Established (year)"><Input aria-label="Established (year)" type="number" min={1800} max={2100} value={f.establishedYear} onChange={set('establishedYear')} /></Field>
            <Field label="Accreditations" hint="e.g. UGC, NAAC A+, AICTE"><Input aria-label="Accreditations" value={f.accreditations} onChange={set('accreditations')} maxLength={300} /></Field>
            <Field label="Highlights" hint="One per line, up to 10"><Textarea aria-label="Highlights" rows={4} value={f.highlights} onChange={set('highlights')} /></Field>
            <Field label="Sports facilities" hint="One per line, e.g. 400 m synthetic track"><Textarea aria-label="Sports facilities" rows={4} value={f.facilities} onChange={set('facilities')} /></Field>
          </Part>
          <Part title="Photos (up to 12)" plain>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {f.galleryUrls.map((url, i) => (
            <div key={url} className="group relative aspect-[4/3] overflow-hidden rounded-lg bg-slate-100">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={url} alt={`Gallery ${i + 1}`} className="h-full w-full object-cover" />
              <button
                type="button"
                className="absolute right-1.5 top-1.5 rounded bg-white/90 px-2 py-0.5 text-xs font-semibold text-slate-700 shadow hover:bg-white"
                onClick={() => setF({ ...f, galleryUrls: f.galleryUrls.filter((_, j) => j !== i) })}
              >
                Remove
              </button>
            </div>
          ))}
        </div>
        <input ref={galleryInput} type="file" accept={IMAGE_TYPES} multiple className="hidden" onChange={(e) => addGallery(e.target.files)} />
        <Button className="mt-4" size="sm" variant="secondary" loading={uploadingGallery} disabled={f.galleryUrls.length >= 12} onClick={() => galleryInput.current?.click()}>
          Add photos
        </Button>
          </Part>

          <Part title="Admissions contact (public)">
            <Field label="Email"><Input aria-label="Admissions email" type="email" value={f.publicEmail} onChange={set('publicEmail')} /></Field>
            <Field label="Phone"><Input aria-label="Admissions phone" value={f.publicPhone} onChange={set('publicPhone')} maxLength={20} /></Field>
            <Field label="Campus address" className="sm:col-span-2"><Input aria-label="Campus address" value={f.address} onChange={set('address')} maxLength={300} /></Field>
          </Part>
          <Part title="Social links">
            {SOCIAL.map((k) => (
              <Field key={k} label={k === 'x' ? 'X (Twitter)' : k[0].toUpperCase() + k.slice(1)}>
                <Input aria-label={k} value={f.socialLinks[k] ?? ''} onChange={(e) => setF({ ...f, socialLinks: { ...f.socialLinks, [k]: e.target.value } })} placeholder="https://" />
              </Field>
            ))}
          </Part>
        </div>
      </MoreOptions>

      {canFeature && (
        <Card title="Homepage">
          <Checkbox checked={f.featured} onChange={(e) => setF({ ...f, featured: e.target.checked })} label="Feature this university on the public homepage" />
        </Card>
      )}

      {canEdit && (
        <div className="sticky bottom-0 z-10 flex justify-end border-t border-ink/15 bg-paper py-3">
          <Button size="lg" loading={busy} onClick={save}>
            Save
          </Button>
        </div>
      )}
    </div>
  );
}
