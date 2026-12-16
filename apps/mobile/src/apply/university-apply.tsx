import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useAuth } from '@/auth/auth-context';
import { api, type ApiError } from '@/lib/api';
import { absoluteApiUrl } from '@/lib/config';
import { date } from '@/lib/format';
import type { CatalogUniversity } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { freeUsage, usageFull } from '@/membership/limit-pitch';
import type { MembershipView } from '@/membership/promo';
import { Button } from '@/ui/components';
import { Display, Eyebrow, Text } from '@/ui/text';
import { colors, fonts, space } from '@/ui/theme';
import { useToast } from '@/ui/toast';

/** A university the athlete applied to directly ("Apply here"), checked by our team. */
export interface UniversityRequest {
  id: string;
  universityId: string;
  universityName: string;
  status: 'NEW' | 'IN_REVIEW' | 'CLOSED' | 'WITHDRAWN';
  requestedAt: string;
}

const ACTIVE = ['NEW', 'IN_REVIEW'];
const LABEL: Record<string, string> = { NEW: 'Applied', IN_REVIEW: 'Our team is checking', CLOSED: 'Closed', WITHDRAWN: 'Withdrawn' };

/**
 * `only` (a university id) shows just that one, for its own page.
 *
 * Partner universities without a scholarship listed yet, each with "Apply here". It sends the athlete's profile to our
 * team, who take it up with the university; it counts towards the free limits like a scholarship application.
 */
export function UniversityApplySection({ q = '', sport = '', only, onChange }: { q?: string; sport?: string; only?: string; onChange?: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const { status } = useAuth();
  const authed = status === 'authenticated';
  const universities = useApi<CatalogUniversity[]>('/catalog/universities');
  const requests = useApi<{ items: UniversityRequest[] }>(authed ? '/applications/mine/university-requests' : null);
  const apps = useApi<{ items: { universityId: string; status: string }[] }>(authed ? '/applications/mine' : null, { pageSize: 50 });
  const ms = useApi<MembershipView>(authed ? '/marketing/membership' : null);
  const [busy, setBusy] = useState<string | null>(null);
  const [needMember, setNeedMember] = useState(false);

  if (!universities.data || (authed && !requests.data)) return null;
  const term = q.trim().toLowerCase();
  const list = universities.data.filter(
    (u) =>
      u.openPrograms === 0 &&
      (!only || u.id === only) &&
      (!term || [u.name, u.shortName, u.city, u.state].some((x) => x?.toLowerCase().includes(term))) &&
      // Most profiles do not list their sports yet; leave those in rather than hide them.
      (!sport || u.sportsOffered.length === 0 || u.sportsOffered.includes(sport)),
  );
  if (!list.length) return null;
  const items = requests.data?.items ?? [];
  const byUniversity = new Map(items.map((r) => [r.universityId, r]));
  const full = needMember || (!!ms.data && !ms.data.member && !!apps.data && usageFull(ms.data.limits, freeUsage(apps.data.items, items)));

  const run = async (id: string, path: string, body: unknown, done: string) => {
    setBusy(id);
    try {
      await api(path, { method: 'POST', body });
      setNeedMember(false);
      toast(done);
    } catch (e) {
      const err = e as ApiError;
      if (err.code === 'MEMBERSHIP_REQUIRED') setNeedMember(true);
      toast(err.message, 'error');
    } finally {
      await requests.refresh();
      setBusy(null);
      onChange?.();
    }
  };

  return (
    <View style={{ gap: space.md, marginTop: space.md }}>
      {only ? (
        <Text style={st.intro}>
          No scholarship is listed here yet. Apply and our team will check your profile and contact you about what is possible. This does not confirm a scholarship or a seat.
        </Text>
      ) : (
      <View>
        <Eyebrow color={colors.brand600}>{`${list.length} universit${list.length === 1 ? 'y' : 'ies'}`}</Eyebrow>
        <Display size={28} style={{ marginTop: 4 }}>
          Apply to a university
        </Display>
        <Text style={st.intro}>
          These partner universities have no scholarship listed here yet. Apply and our team will check your profile and contact you about what is possible. This does not confirm a
          scholarship or a seat.
        </Text>
      </View>
      )}
      {list.map((u) => {
        const r = byUniversity.get(u.id);
        const applied = !!r && ACTIVE.includes(r.status);
        const logo = absoluteApiUrl(u.logoUrl);
        return (
          <View key={u.id} style={[st.card, applied && { borderColor: colors.ink }]}>
            <View style={st.top}>
              <View style={st.logo}>{logo ? <Image source={logo} style={{ width: 34, height: 34 }} contentFit="contain" /> : <Ionicons name="school" size={22} color={colors.brand600} />}</View>
              <View style={{ flex: 1 }}>
                <Text style={st.name}>{u.name}</Text>
                <Text style={st.place}>{[u.city, u.state].filter(Boolean).join(', ') || 'India'}</Text>
              </View>
            </View>
            {applied ? (
              <View style={st.applied}>
                <Ionicons name="checkmark-circle" size={18} color={colors.accent700} />
                <Text style={st.appliedText}>{LABEL[r.status]}</Text>
                <Pressable
                  disabled={busy !== null}
                  hitSlop={10}
                  accessibilityRole="button"
                  accessibilityLabel={`Withdraw from ${u.name}`}
                  onPress={() => run(u.id, `/applications/mine/university-requests/${r.id}/withdraw`, {}, 'Withdrawn')}
                >
                  <Text style={st.withdraw}>Withdraw</Text>
                </Pressable>
              </View>
            ) : full ? (
              <Button title="Become a member to apply" variant="secondary" onPress={() => router.navigate('/member')} />
            ) : (
              <Button
                title="Apply here"
                loading={busy === u.id}
                disabled={busy !== null}
                onPress={() =>
                  authed ? run(u.id, '/applications/mine/university-requests', { universityId: u.id }, 'Applied. Our team will check your profile and contact you.') : router.push({ pathname: '/login', params: { next: `/universities/${u.slug}` } })
                }
              />
            )}
          </View>
        );
      })}
    </View>
  );
}

/** The athlete's university requests, for the applications tab. */
export function UniversityRequestList({ items }: { items: UniversityRequest[] }) {
  if (!items.length) return null;
  return (
    <View style={{ gap: space.sm, marginTop: space.sm }}>
      {items.map((r) => (
        <View key={r.id} style={[st.card, { gap: 4 }]}>
          <Text style={st.name}>{r.universityName}</Text>
          <Text style={st.place}>
            {LABEL[r.status] ?? r.status} · {date(r.requestedAt)}
          </Text>
        </View>
      ))}
      <Text style={st.place}>Our team checks these by hand and contacts you.</Text>
    </View>
  );
}

const st = StyleSheet.create({
  intro: { fontSize: 14, lineHeight: 20, color: colors.slate600, marginTop: space.sm },
  card: { backgroundColor: colors.chalk, borderRadius: 18, borderWidth: 1, borderColor: colors.line, padding: space.lg, gap: space.md },
  top: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  logo: { width: 44, height: 44, borderRadius: 12, backgroundColor: colors.brand50, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  name: { fontSize: 16, lineHeight: 21, fontFamily: fonts.extrabold, color: colors.ink },
  place: { fontSize: 13, color: colors.slate500 },
  applied: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44 },
  appliedText: { flex: 1, fontSize: 14.5, fontFamily: fonts.bold, color: colors.ink },
  withdraw: { fontSize: 13.5, color: colors.slate600, textDecorationLine: 'underline' },
});
