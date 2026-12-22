import { OPEN_REQUEST_STATUSES } from '@aci/contracts';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { useAuth } from '@/auth/auth-context';
import { useApi } from '@/lib/use-api';
import { Eyebrow, Text } from '@/ui/text';
import { colors, fonts, radius, space } from '@/ui/theme';
import { Coin } from './coin';
import { inr, limitText, type MembershipView } from './promo';

const DEAD = ['REJECTED', 'UNIVERSITY_REJECTED', 'WITHDRAWN', 'EXPIRED'];
const TERMINAL = ['AWARDED', ...DEAD];

type Item = { universityId: string; status: string };

/** Free allowance used, counted the way the application service counts it: scholarship applications and university requests share it. */
export function freeUsage(applications: Item[], requests: Item[]) {
  const open = applications.filter((a) => !TERMINAL.includes(a.status));
  const asked = requests.filter((r) => OPEN_REQUEST_STATUSES.includes(r.status));
  const covered = new Set(open.map((a) => a.universityId));
  return {
    unis: new Set([...applications.filter((a) => !DEAD.includes(a.status)), ...asked].map((x) => x.universityId)).size,
    open: open.length + asked.filter((r) => !covered.has(r.universityId)).length,
  };
}

export function usageFull(limits: MembershipView['limits'], u: { unis: number; open: number }): boolean {
  const { nonMemberUniversities: maxU, nonMemberOpenApplications: maxO } = limits;
  return (maxU !== null && u.unis >= maxU) || (maxO !== null && u.open >= maxO);
}

/** "1 of 2" with one segment per allowed item; red when full. */
function Meter({ label, used, max }: { label: string; used: number; max: number }) {
  const full = used >= max;
  return (
    <View style={{ flex: 1, minWidth: 120 }}>
      <View style={st.meterHead}>
        <Text style={st.meterLabel}>{label}</Text>
        <Text style={[st.meterValue, full && { color: colors.brand600 }]}>
          {Math.min(used, max)} of {max}
        </Text>
      </View>
      <View style={st.segs}>
        {Array.from({ length: max }, (_, i) => (
          <View key={i} style={[st.seg, i < used && { backgroundColor: full ? colors.brand600 : colors.ink }]} />
        ))}
      </View>
    </View>
  );
}

/**
 * Banner for signed-in athletes without a membership: how much of the free allowance is used (counted the way the
 * application service counts it) and the way past it. Renders nothing for members, signed-out visitors, or when
 * membership is off.
 */
export function LimitPitch() {
  const router = useRouter();
  const { status } = useAuth();
  const authed = status === 'authenticated';
  const ms = useApi<MembershipView>(authed ? '/marketing/membership' : null);
  const apps = useApi<{ items: Item[] }>(authed ? '/applications/mine' : null, { pageSize: 50 });
  const requests = useApi<{ items: Item[] }>(authed ? '/applications/mine/university-requests' : null);
  const m = ms.data;
  if (!authed || !m || m.member || !m.canBuy || !apps.data || (requests.loading && !requests.data)) return null;
  const used = freeUsage(apps.data.items, requests.data?.items ?? []);
  const { unis, open } = used;
  const { nonMemberUniversities: maxU, nonMemberOpenApplications: maxO } = m.limits;
  const full = usageFull(m.limits, used);
  return (
    <View style={[st.box, full && st.boxFull]}>
      <Eyebrow color={full ? colors.brand600 : colors.slate500}>{full ? 'Free limit reached' : 'Free account'}</Eyebrow>
      <Text style={st.title}>
        {full
          ? 'You have used your free applications. Become a member to apply to more universities and be shown first.'
          : `${limitText(m.limits) ? `Free accounts can apply to ${limitText(m.limits)}. ` : ''}Members have no limit and are shown first.`}
      </Text>
      <View style={st.meters}>
        {maxU !== null ? <Meter label="Universities" used={unis} max={maxU} /> : null}
        {maxO !== null ? <Meter label="Open applications" used={open} max={maxO} /> : null}
      </View>
      <Pressable onPress={() => router.navigate('/member')} style={({ pressed }) => [st.cta, pressed && { opacity: 0.9 }]} accessibilityRole="button">
        <Coin size={22} />
        <Text style={st.ctaText}>Become a member · {inr(m.price.amountInr)}/yr</Text>
      </Pressable>
    </View>
  );
}

const st = StyleSheet.create({
  box: { borderWidth: 2, borderColor: colors.ink, borderRadius: radius.md, backgroundColor: colors.chalk, padding: space.md, gap: space.sm },
  boxFull: { borderColor: colors.brand600, backgroundColor: '#fdf1f1' },
  title: { fontSize: 15, fontFamily: fonts.extrabold, color: colors.ink, lineHeight: 20 },
  meters: { flexDirection: 'row', flexWrap: 'wrap', gap: space.lg, marginTop: 2 },
  meterHead: { flexDirection: 'row', justifyContent: 'space-between', gap: space.sm },
  meterLabel: { fontSize: 12.5, color: colors.slate600 },
  meterValue: { fontSize: 12.5, fontFamily: fonts.extrabold, color: colors.ink },
  segs: { flexDirection: 'row', gap: 4, marginTop: 6 },
  seg: { flex: 1, height: 7, borderRadius: 4, backgroundColor: 'rgba(18,17,16,0.1)' },
  cta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: colors.brand600, borderRadius: radius.sm, paddingVertical: 12, marginTop: space.xs },
  ctaText: { fontSize: 15, fontFamily: fonts.extrabold, color: colors.white },
});
