import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { hasRole, SPORTS } from '@aci/contracts';
import { useAuth } from '@/auth/auth-context';
import { api } from '@/lib/api';
import { changed, isLive, lines, withChanges, type University } from '@/lib/catalogue';
import { useApi } from '@/lib/use-api';
import { Button, Card, ErrorState, Loader } from '@/ui/components';
import { Field } from '@/ui/field';
import { MultiChoice, Photos } from '@/ui/form';
import { Screen } from '@/ui/screen';
import { Text } from '@/ui/text';
import { colors, space } from '@/ui/theme';
import { useToast } from '@/ui/toast';

const SOCIAL = [['instagram', 'Instagram'], ['facebook', 'Facebook'], ['youtube', 'YouTube'], ['linkedin', 'LinkedIn'], ['x', 'X (Twitter)']] as const;
const webAddress = (s: string) => (/^https?:\/\//.test(s.trim()) ? s.trim() : `https://${s.trim()}`);

/** What the server gets; empty means cleared. */
const page = (f: ReturnType<typeof start>) => ({
  name: f.name.trim(),
  shortName: f.shortName.trim() || null,
  city: f.city.trim() || null,
  state: f.state.trim() || null,
  address: f.address.trim() || null,
  website: f.website.trim() ? webAddress(f.website) : null,
  tagline: f.tagline.trim() || null,
  description: f.description.trim() || null,
  establishedYear: f.year.trim() ? Number(f.year) : null,
  accreditations: f.accreditations.trim() || null,
  publicEmail: f.email.trim() || null,
  publicPhone: f.phone.trim() || null,
  highlights: lines(f.highlights),
  facilities: lines(f.facilities),
  sportsOffered: f.sports,
  logoUrl: f.logo[0] ?? null,
  coverImageUrl: f.cover[0] ?? null,
  galleryUrls: f.gallery,
  socialLinks: Object.fromEntries(SOCIAL.filter(([k]) => f.social[k]?.trim()).map(([k]) => [k, webAddress(f.social[k]!)])),
});

const start = (u?: University) => ({
  name: u?.name ?? '',
  shortName: u?.shortName ?? '',
  city: u?.city ?? '',
  state: u?.state ?? '',
  address: u?.address ?? '',
  website: u?.website ?? '',
  tagline: u?.tagline ?? '',
  description: u?.description ?? '',
  year: u?.establishedYear ? String(u.establishedYear) : '',
  accreditations: u?.accreditations ?? '',
  email: u?.publicEmail ?? '',
  phone: u?.publicPhone ?? '',
  highlights: u?.highlights.join('\n') ?? '',
  facilities: u?.facilities.join('\n') ?? '',
  sports: u?.sportsOffered ?? ([] as string[]),
  logo: u?.logoUrl ? [u.logoUrl] : ([] as string[]),
  cover: u?.coverImageUrl ? [u.coverImageUrl] : ([] as string[]),
  gallery: u?.galleryUrls ?? ([] as string[]),
  social: { ...(u?.socialLinks ?? {}) } as Partial<Record<(typeof SOCIAL)[number][0], string>>,
});

export default function EditUniversity() {
  const { user } = useAuth();
  const id = useLocalSearchParams<{ id?: string }>().id ?? user?.universityId ?? undefined;
  const { data, error, reload } = useApi<University>(id ? `/universities/${id}` : null);
  if (id && !data) return error ? <ErrorState message={error.message} onRetry={reload} /> : <Loader />;
  return <Form university={data && withChanges(data)} />;
}

function Form({ university: u }: { university?: University }) {
  const toast = useToast();
  const { user } = useAuth();
  // A university changes its page, but not its name: that is in the agreements
  const rep = hasRole(user, 'UNIVERSITY_REP');
  const [first] = useState(() => start(u));
  const [f, setF] = useState(first);
  const [busy, setBusy] = useState(false);
  const text = (k: keyof typeof f) => ({ value: f[k] as string, onChangeText: (v: string) => setF((x) => ({ ...x, [k]: v })) });

  const save = async () => {
    const now = page(f);
    setBusy(true);
    try {
      if (u) {
        const body = changed(page(first), now);
        if (Object.keys(body).length) {
          await api(`/universities/${u.id}${rep ? '/profile' : ''}`, { method: 'PATCH', body });
          toast(isLive(u) ? 'Sent for approval' : 'Saved');
        }
        router.back();
      } else {
        const body = Object.fromEntries(Object.entries(now).filter(([, v]) => v !== null && !(Array.isArray(v) && !v.length)));
        const made = await api<University>('/universities', { body });
        toast('Draft saved');
        router.replace({ pathname: '/catalogue/university/[id]', params: { id: made.id } });
      }
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: rep ? 'Edit your page' : u ? 'Edit university' : 'New university' }} />
      {u && isLive(u) ? <Text style={{ fontSize: 14.5, lineHeight: 21, color: colors.slate600 }}>This page is public. Your changes wait until {rep ? 'Alumni Connect India' : 'a second person'} approves them.</Text> : null}
      <Card title="Basics">
        <View style={{ gap: space.lg }}>
          {rep ? null : <Field label="Name" maxLength={200} {...text('name')} />}
          {rep ? null : <Field label="Short name" hint="For example LPU" maxLength={40} {...text('shortName')} />}
          <Field label="City" maxLength={80} {...text('city')} />
          <Field label="State" maxLength={80} {...text('state')} />
          <Field label="Address" maxLength={300} {...text('address')} />
          <Field label="Website" maxLength={300} autoCapitalize="none" autoCorrect={false} keyboardType="url" {...text('website')} />
          <Field label="Founded in" maxLength={4} keyboardType="number-pad" {...text('year')} />
        </View>
      </Card>
      <Card title="Photos">
        <View style={{ gap: space.xl }}>
          <Photos label="Logo" max={1} value={f.logo} onChange={(logo) => setF((x) => ({ ...x, logo }))} />
          <Photos label="Cover photo" hint="The wide picture at the top of the page" max={1} value={f.cover} onChange={(cover) => setF((x) => ({ ...x, cover }))} />
          <Photos label="Gallery" hint="Up to 12: campus, grounds, hostel. Do not use photos that show athletes without their permission." max={12} value={f.gallery} onChange={(gallery) => setF((x) => ({ ...x, gallery }))} />
        </View>
      </Card>
      <Card title="About">
        <View style={{ gap: space.lg }}>
          <Field label="Line under the name" maxLength={160} {...text('tagline')} />
          <Field label="Description" multiline maxLength={4000} {...text('description')} />
          <Field label="Accreditation" hint="For example NAAC A++" maxLength={300} {...text('accreditations')} />
          <Field label="Highlights" hint="One per line, up to 10" multiline {...text('highlights')} />
          <Field label="Facilities" hint="One per line, up to 20" multiline {...text('facilities')} />
          <MultiChoice label="Sports" options={SPORTS} value={f.sports} onChange={(sports) => setF((x) => ({ ...x, sports }))} />
        </View>
      </Card>
      <Card title="Contact on the public page">
        <View style={{ gap: space.lg }}>
          <Field label="Email" autoCapitalize="none" autoCorrect={false} keyboardType="email-address" {...text('email')} />
          <Field label="Phone" maxLength={20} keyboardType="phone-pad" {...text('phone')} />
        </View>
      </Card>
      <Card title="Social media">
        <View style={{ gap: space.lg }}>
          {SOCIAL.map(([k, label]) => (
            <Field key={k} label={label} placeholder="https://" autoCapitalize="none" autoCorrect={false} keyboardType="url" value={f.social[k] ?? ''} onChangeText={(v) => setF((x) => ({ ...x, social: { ...x.social, [k]: v } }))} />
          ))}
        </View>
      </Card>
      <Button title={u ? 'Save' : 'Save as draft'} loading={busy} disabled={f.name.trim().length < 2} onPress={() => void save()} />
      <Text style={{ fontSize: 13.5, lineHeight: 19, color: colors.slate500 }}>{rep ? 'To change the name of the university, ask Alumni Connect India.' : 'Agreements and seat allocations are in the web portal.'}</Text>
    </Screen>
  );
}
