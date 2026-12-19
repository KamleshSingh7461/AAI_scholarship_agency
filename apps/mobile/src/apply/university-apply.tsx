import { OPEN_REQUEST_STATUSES, UNIVERSITY_REQUEST_LABEL, type UniversityRequestStatus } from '@aci/contracts';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { useAuth } from '@/auth/auth-context';
import { api } from '@/lib/api';
import { absoluteApiUrl } from '@/lib/config';
import { date } from '@/lib/format';
import type { CatalogUniversity } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { Button } from '@/ui/components';
import { Display, Eyebrow, Text } from '@/ui/text';
import { colors, fonts, space } from '@/ui/theme';
import { useToast } from '@/ui/toast';

/** An application to a university without a listed scholarship, checked by our team. */
export interface UniversityRequest {
  id: string;
  universityId: string;
  universityName: string;
  status: UniversityRequestStatus;
  requestedAt: string;
  applicationId: string | null;
}

/**
 * Every partner university, each with Apply (or where the athlete's application there stands).
 * `only` (a university id) shows just that one, for its own page.
 */
export function UniversityApplySection({ q = '', sport = '', only }: { q?: string; sport?: string; only?: string }) {
  const router = useRouter();
  const { status } = useAuth();
  const authed = status === 'authenticated';
  const universities = useApi<CatalogUniversity[]>('/catalog/universities');
  const requests = useApi<{ items: UniversityRequest[] }>(authed ? '/applications/mine/university-requests' : null);
  useFocusEffect(
    useCallback(() => {
      if (authed) void requests.refresh();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [authed]),
  );

  if (!universities.data || (authed && !requests.data)) return null;
  const term = q.trim().toLowerCase();
  const list = universities.data.filter(
    (u) =>
      (!only || u.id === only) &&
      (!term || [u.name, u.shortName, u.city, u.state].some((x) => x?.toLowerCase().includes(term))) &&
      // Most profiles do not list their sports yet; leave those in rather than hide them.
      (!sport || u.sportsOffered.length === 0 || u.sportsOffered.includes(sport)),
  );
  if (!list.length) return null;
  const byUniversity = new Map((requests.data?.items ?? []).map((r) => [r.universityId, r]));

  return (
    <View style={{ gap: space.md, marginTop: space.md }}>
      {only ? (
        <Text style={st.intro}>Our team checks your application and takes it up with the university. It is free, and it does not confirm a scholarship or a seat.</Text>
      ) : (
        <View>
          <Eyebrow color={colors.brand600}>{`${list.length} universit${list.length === 1 ? 'y' : 'ies'}`}</Eyebrow>
          <Display size={28} style={{ marginTop: 4 }}>
            Universities
          </Display>
          <Text style={st.intro}>Apply to any of these. Our team checks your application and takes it up with the university.</Text>
        </View>
      )}
      {list.map((u) => {
        const r = byUniversity.get(u.id);
        const applied = !!r && OPEN_REQUEST_STATUSES.includes(r.status);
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
              <Pressable style={st.applied} accessibilityRole="button" accessibilityLabel={`See your application to ${u.name}`} onPress={() => router.push('/me')}>
                <Ionicons name="checkmark-circle" size={18} color={colors.accent700} />
                <Text style={st.appliedText}>{UNIVERSITY_REQUEST_LABEL[r.status]}</Text>
                <Text style={st.link}>See it</Text>
              </Pressable>
            ) : (
              // The apply page asks for login when needed, and comes back to this university.
              <Button title="Apply" onPress={() => router.push(`/universities/${u.slug}/apply`)} />
            )}
          </View>
        );
      })}
    </View>
  );
}

/** The athlete's applications to universities, for the applications tab: status, the next step and Withdraw. */
export function UniversityRequestList({ items, needsDocuments, onChange }: { items: UniversityRequest[]; needsDocuments: boolean; onChange: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  if (!items.length) return null;
  const withdraw = async (r: UniversityRequest) => {
    setBusy(r.id);
    try {
      await api(`/applications/mine/university-requests/${r.id}/withdraw`, { method: 'POST', body: {} });
      toast('Application withdrawn');
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(null);
      onChange();
    }
  };
  const ask = (r: UniversityRequest) =>
    Alert.alert('Withdraw this application?', `Your application to ${r.universityName} will stop. You can apply again later.`, [
      { text: 'Keep it', style: 'cancel' },
      { text: 'Withdraw', style: 'destructive', onPress: () => void withdraw(r) },
    ]);
  return (
    <View style={{ gap: space.sm, marginTop: space.sm }}>
      {items.map((r) => (
        <View key={r.id} style={[st.card, { gap: space.sm }]}>
          <View style={{ gap: 4 }}>
            <Text style={st.name}>{r.universityName}</Text>
            <Text style={[st.state, r.status === 'INTERESTED' && { color: colors.accent700 }]}>{UNIVERSITY_REQUEST_LABEL[r.status]}</Text>
            <Text style={st.place}>Applied {date(r.requestedAt)}</Text>
          </View>
          {OPEN_REQUEST_STATUSES.includes(r.status) && needsDocuments ? (
            <Text style={st.next}>To process it, we still need your documents. Add them and submit your profile.</Text>
          ) : r.status === 'INTERESTED' ? (
            <Text style={st.next}>Our team will contact you with the next step.</Text>
          ) : null}
          {OPEN_REQUEST_STATUSES.includes(r.status) && needsDocuments ? <Button title="Add my documents" onPress={() => router.push('/profile/quick')} /> : null}
          {r.status === 'CONVERTED' && r.applicationId ? (
            <Button title="See the scholarship application" variant="secondary" onPress={() => router.push({ pathname: '/application/[id]', params: { id: r.applicationId! } })} />
          ) : null}
          {OPEN_REQUEST_STATUSES.includes(r.status) ? (
            <Pressable disabled={busy !== null} style={st.withdrawBtn} accessibilityRole="button" accessibilityLabel={`Withdraw from ${r.universityName}`} onPress={() => ask(r)}>
              <Text style={st.link}>Withdraw</Text>
            </Pressable>
          ) : null}
        </View>
      ))}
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
  link: { fontSize: 13.5, color: colors.slate600, textDecorationLine: 'underline' },
  state: { fontSize: 14, fontFamily: fonts.bold, color: colors.ink },
  next: { fontSize: 14, lineHeight: 20, color: colors.slate600 },
  withdrawBtn: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' },
});
