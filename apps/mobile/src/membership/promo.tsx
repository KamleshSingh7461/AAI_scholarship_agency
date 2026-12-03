import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Pressable, Share, StyleSheet, View } from 'react-native';
import { date } from '@/lib/format';
import { Coin } from './coin';
import { Display, Eyebrow, Text } from '@/ui/text';
import { colors, radius, shadow, space } from '@/ui/theme';

/** What /marketing/membership returns. */
export interface MembershipView {
  member: boolean;
  /** Earned the Elite badge (10+ invited athletes are members). */
  elite?: boolean;
  current: { id: string; membershipNo: string; status: string; startsAt: string | null; endsAt: string | null; couponCode: string | null } | null;
  upcoming: { id: string; startsAt: string | null; endsAt: string | null } | null;
  canBuy: boolean;
  buyBlockedReason: string | null;
  price: { amountInr: number; gstInr: number; gstPercent: number; durationMonths: number };
  welcomeCoins: number;
  profileComplete: boolean;
  coins: number;
  limits: { nonMemberUniversities: number | null; nonMemberOpenApplications: number | null };
  invoices: { membershipId: string; membershipNo: string; paidAt: string | null; amountInr: number; status: string; invoiceNo: string | null; invoiceDocumentId: string | null }[];
}

export const inr = (n: number) => `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
export const num = (n: number) => n.toLocaleString('en-IN');

/** "2 universities and 3 open applications", or null when free accounts have no limits. */
export function limitText(l: MembershipView['limits']): string | null {
  const parts = [
    l.nonMemberUniversities !== null ? `${l.nonMemberUniversities} universit${l.nonMemberUniversities === 1 ? 'y' : 'ies'}` : null,
    l.nonMemberOpenApplications !== null ? `${l.nonMemberOpenApplications} open application${l.nonMemberOpenApplications === 1 ? '' : 's'}` : null,
  ].filter(Boolean);
  return parts.length ? parts.join(' and ') : null;
}

/** Red "Member" pill with the ACI Coin. */
export function MemberBadge() {
  return (
    <View style={st.badge}>
      <Coin size={14} />
      <Text style={st.badgeText}>MEMBER</Text>
    </View>
  );
}

function Tick({ label }: { label: string }) {
  return (
    <View style={st.tickRow}>
      <Ionicons name="checkmark-circle" size={18} color={colors.brand400} />
      <Text style={st.tickText}>{label}</Text>
    </View>
  );
}

/**
 * The "become a member" panel for athletes who are not members; for members, a slim card with
 * the badge, coins and coupon. Renders nothing while loading or when membership is switched off.
 */
export function MembershipPromo({ m }: { m: MembershipView | null | undefined }) {
  const router = useRouter();
  if (!m) return null;
  if (m.member && m.current) {
    const coupon = m.current.couponCode;
    return (
      <View style={st.memberCard}>
        <View style={st.memberTop}>
          <MemberBadge />
          <Pressable onPress={() => router.push('/rewards')} hitSlop={8} accessibilityRole="link">
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Coin size={18} />
              <Text style={st.memberCoins}>{num(m.coins)} coins ›</Text>
            </View>
          </Pressable>
        </View>
        <Text style={st.memberText}>Your applications are shown first{m.current.endsAt ? ` until ${date(m.current.endsAt)}` : ''}.</Text>
        {coupon ? (
          <Pressable
            onPress={() => Share.share({ message: coupon })}
            style={({ pressed }) => [st.couponPill, pressed && { opacity: 0.85 }]}
            accessibilityRole="button"
            accessibilityLabel={`FGSN Learn coupon ${coupon}. Share or copy`}
          >
            <View style={{ flex: 1 }}>
              <Eyebrow color={colors.onInkMuted} style={{ fontSize: 9.5 }}>
                FGSN Learn coupon
              </Eyebrow>
              <Text style={st.couponCode} selectable>
                {coupon}
              </Text>
            </View>
            <Ionicons name="copy-outline" size={18} color={colors.onInk} />
          </Pressable>
        ) : null}
      </View>
    );
  }
  if (!m.canBuy) return null;
  const lim = limitText(m.limits);
  const lapsed = !!m.current && m.current.status !== 'ACTIVE';
  return (
    <Pressable onPress={() => router.push('/membership')} style={({ pressed }) => [st.promo, pressed && { opacity: 0.95 }]} accessibilityRole="button" accessibilityLabel="Become a member">
      <View style={st.checker} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Coin size={22} />
        <Eyebrow color={colors.brand400}>{lapsed ? 'Your membership has ended' : 'Athlete membership'}</Eyebrow>
      </View>
      <Display size={32} color={colors.chalk} style={{ marginTop: space.sm }}>
        {lapsed ? 'Come back to the front of the queue.' : 'Get seen first. Apply everywhere.'}
      </Display>
      <View style={{ gap: 6, marginTop: space.md }}>
        <Tick label={lim ? `Unlimited universities (free: ${lim})` : 'Unlimited universities'} />
        <Tick label="Shown first to universities" />
        <Tick label={`${num(m.welcomeCoins)} ACI Coins + FGSN Learn coupon`} />
      </View>
      <View style={st.promoFoot}>
        <View style={st.cta}>
          <Text style={st.ctaText}>Become a member</Text>
          <Ionicons name="arrow-forward" size={16} color={colors.white} />
        </View>
        <Text style={st.price}>
          {inr(m.price.amountInr)}/yr{'\n'}
          <Text style={st.priceSub}>about {inr(Math.round(m.price.amountInr / 12))}/month</Text>
        </Text>
      </View>
    </Pressable>
  );
}

const st = StyleSheet.create({
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.brand600, borderRadius: 3, paddingLeft: 2, paddingRight: 7, paddingVertical: 2, alignSelf: 'flex-start' },
  badgeText: { fontSize: 10, fontWeight: '900', letterSpacing: 1.2, color: colors.white },
  memberCard: { backgroundColor: colors.ink, borderRadius: radius.md, padding: space.lg, ...shadow },
  memberTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  memberCoins: { color: colors.onInk, fontSize: 14, fontWeight: '800' },
  memberText: { color: colors.onInkMuted, fontSize: 13.5, lineHeight: 19, marginTop: space.sm },
  couponPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: 'rgba(243,239,230,0.3)',
    borderRadius: radius.sm,
    padding: space.md,
    marginTop: space.md,
  },
  couponCode: { color: colors.onInk, fontSize: 18, fontWeight: '900', letterSpacing: 1.5, marginTop: 2 },
  promo: { backgroundColor: colors.ink, borderRadius: radius.md, padding: space.xl, paddingRight: space.xl + 8, overflow: 'hidden', ...shadow },
  checker: { position: 'absolute', top: 0, bottom: 0, right: 0, width: 8, backgroundColor: colors.brand600 },
  tickRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  tickText: { color: colors.onInk, fontSize: 14, fontWeight: '600', flexShrink: 1 },
  promoFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md, marginTop: space.lg, flexWrap: 'wrap' },
  cta: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.brand600, borderRadius: radius.sm, paddingHorizontal: space.lg, height: 46 },
  ctaText: { color: colors.white, fontSize: 15, fontWeight: '900' },
  price: { color: colors.chalk, fontSize: 18, fontWeight: '900', textAlign: 'right' },
  priceSub: { color: colors.onInkMuted, fontSize: 12, fontWeight: '600' },
});
