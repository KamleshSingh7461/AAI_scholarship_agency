import { Ionicons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Display, Eyebrow, Text } from '@/ui/text';
import { colors, radius, space } from '@/ui/theme';
import { Coin } from './coin';

type IconName = keyof typeof Ionicons.glyphMap;
/** An Ionicons name, or 'aci-coin' for the ACI Coin. */
type BenefitIcon = IconName | 'aci-coin';

/** What /marketing/rewards/me returns. */
export interface RewardsMine {
  code: string;
  signupLink: string;
  websiteLink: string;
  programme: { enabled: boolean; tiers: { at: number; coins: number }[]; afterLastTier: number; parentBonusPct: number; expiryDays: number };
  profileComplete: boolean;
  coins: number;
  nextExpiry: { at: string; coins: number } | null;
  earned: { welcome: number; referrals: number; bonus: number; boost: number; other: number };
  counts: { invited: number; completed: number; pending: number };
  next: { at: number; coins: number } | null;
  memberReferrals: number;
  boosts: { members: number; step: number; multiplier: number; perks: string[]; coins: number; normalCoins: number; reached: boolean }[];
  perks: { id: string; kind: string; milestone: number; couponCode: string | null; status: string; unlockedAt: string; deliveredAt: string | null; note: string | null }[];
  elite: boolean;
  invited: { name: string; joinedAt: string; profileCompletedAt: string | null; member: boolean; status: 'COUNTED' | 'SIGNED_UP' | 'UNDER_REVIEW' }[];
}

const num = (n: number) => n.toLocaleString('en-IN');
const PERK_TEXT: Record<string, string> = { MASTERCLASS: 'free masterclass', GOODIE_BAG: 'goodie bag', ELITE_BADGE: 'Elite badge' };

/** Tracker stops (every tier and member milestone) and the most coins by the last stop. */
export function trackerModel(me: RewardsMine) {
  const p = me.programme;
  const lastAt = p.tiers[p.tiers.length - 1]?.at ?? 0;
  const boosts = me.boosts ?? [];
  const stopsAt = [...new Set([...p.tiers.map((t) => t.at), ...boosts.map((b) => b.members)])].sort((a, b) => a - b);
  const stops = stopsAt.map((at) => {
    const tier = p.tiers.find((t) => t.at === at);
    const b = boosts.find((x) => (x.step > 0 ? x.step === at : at > lastAt && x.members === at));
    return {
      at,
      signup: tier ? num(tier.coins) : `+${num(p.afterLastTier)} each`,
      member: b ? `${num(b.coins)}${tier ? '' : ' each'}` : tier ? num(tier.coins) : `${num(p.afterLastTier)} each`,
      extra: b?.perks.length ? `+ ${b.perks.map((k) => PERK_TEXT[k] ?? k).join(' + ')}` : undefined,
    };
  });
  const top = stopsAt[stopsAt.length - 1] ?? 0;
  let max = 0;
  for (let k = 1; k <= top; k++) {
    const tier = p.tiers.find((t) => t.at === k);
    const base = tier ? tier.coins : k > lastAt ? p.afterLastTier : 0;
    const b = boosts.find((x) => x.members <= top && (x.step > 0 ? x.step === k : k > lastAt));
    max += base * (b?.multiplier ?? 1);
  }
  return { stops, top, max };
}

/** Dots on a line: what each stop pays for sign-ups, and for members. Ink fill = joined, brand red = members. */
export function MilestoneTrack({ stops, signups, members }: { stops: { at: number; signup: string; member: string; extra?: string }[]; signups: number; members: number }) {
  const fill = (c: number) => {
    const m = stops.length;
    let prev = 0;
    for (let i = 0; i < m; i++) {
      if (c < stops[i].at) return ((i + (c - prev) / Math.max(1, stops[i].at - prev)) / m) * 100;
      prev = stops[i].at;
    }
    return 100;
  };
  return (
    <View>
      <View style={st.line}>
        <View style={[st.fill, { width: `${fill(signups)}%`, backgroundColor: 'rgba(18,17,16,0.35)' }]} />
        <View style={[st.fill, { width: `${fill(members)}%`, backgroundColor: colors.brand600 }]} />
      </View>
      <View style={st.stops}>
        {stops.map((s) => (
          <View key={s.at} style={st.stop}>
            <View style={[st.dot, members >= s.at ? st.dotMember : signups >= s.at ? st.dotJoined : null]} />
            <Text style={st.stopAt}>{s.at} athletes</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Coin size={14} />
              <Text style={st.stopCoins}>{s.signup}</Text>
            </View>
            <Text style={st.stopMember}>Members: {s.member}</Text>
            {s.extra ? <Text style={st.stopExtra}>{s.extra}</Text> : null}
          </View>
        ))}
      </View>
    </View>
  );
}

/** Coupon / prize tile: coloured stub with an icon, details on the right. */
export function PrizeTile({ icon, stub, title, children, locked }: { icon: IconName; stub: 'red' | 'ink'; title: string; children?: ReactNode; locked?: boolean }) {
  const bg = locked ? colors.paper2 : stub === 'red' ? colors.brand600 : colors.ink;
  const fg = locked ? colors.slate400 : colors.white;
  return (
    <View style={[st.tile, locked && st.tileLocked]}>
      <View style={[st.stub, { backgroundColor: bg }]}>
        <View style={st.stubCircle}>
          <Ionicons name={locked ? 'lock-closed' : icon} size={22} color={fg} />
        </View>
        <View style={[st.notch, { top: 10 }]} />
        <View style={[st.notch, { bottom: 10 }]} />
      </View>
      <View style={st.tileBody}>
        <Text style={[st.tileTitle, locked && { color: colors.slate500 }]}>{title}</Text>
        {children}
      </View>
    </View>
  );
}

/** Dark "Member benefits" panel: medallion icons on the top edge of each card. */
export function BenefitCards({ title, items }: { title: string; items: { icon: BenefitIcon; title: string; body: string }[] }) {
  const [first, ...rest] = items;
  return (
    <View style={st.panel}>
      <View style={st.panelHead}>
        <View style={st.rule} />
        <Display size={22} color={colors.chalk}>
          {title}
        </Display>
        <View style={st.rule} />
      </View>
      <View style={st.grid}>
        {first ? <Benefit {...first} wide /> : null}
        {rest.map((b) => (
          <Benefit key={b.title} {...b} />
        ))}
      </View>
    </View>
  );
}

function Benefit({ icon, title, body, wide }: { icon: BenefitIcon; title: string; body: string; wide?: boolean }) {
  return (
    <View style={[st.benefit, wide ? { width: '100%' } : { width: '47.5%' }]}>
      {icon === 'aci-coin' ? (
        <View style={[st.medal, { backgroundColor: colors.ink }]}>
          <Coin size={44} />
        </View>
      ) : (
        <View style={st.medal}>
          <Ionicons name={icon} size={22} color="#fff" />
        </View>
      )}
      <Text style={[st.benefitTitle, wide && { fontSize: 22 }]}>{title}</Text>
      <Text style={st.benefitBody}>{body}</Text>
    </View>
  );
}

/** Ink "Elite" pill with a red shield. */
export function EliteBadge() {
  return (
    <View style={st.elite}>
      <Ionicons name="shield-checkmark" size={10} color={colors.brand400} />
      <Eyebrow color={colors.onInk} style={{ fontSize: 9.5 }}>
        Elite
      </Eyebrow>
    </View>
  );
}

const st = StyleSheet.create({
  line: { position: 'absolute', left: 0, right: 0, top: 7, height: 6, borderRadius: 3, backgroundColor: 'rgba(18,17,16,0.1)', overflow: 'hidden' },
  fill: { position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: 3 },
  stops: { flexDirection: 'row' },
  stop: { flex: 1, alignItems: 'flex-end' },
  dot: { width: 20, height: 20, borderRadius: 10, borderWidth: 3, borderColor: 'rgba(18,17,16,0.25)', backgroundColor: colors.chalk },
  dotJoined: { borderColor: colors.ink },
  dotMember: { borderColor: colors.brand600, backgroundColor: colors.brand600 },
  stopAt: { fontSize: 12, color: colors.slate500, marginTop: space.sm },
  stopCoins: { fontSize: 18, fontWeight: '900', color: colors.ink, textAlign: 'right' },
  stopMember: { fontSize: 11.5, fontWeight: '700', color: colors.brand700, textAlign: 'right', marginTop: 2 },
  stopExtra: { fontSize: 11, color: colors.slate500, textAlign: 'right', lineHeight: 14 },
  tile: { flexDirection: 'row', minHeight: 96, borderRadius: 14, overflow: 'hidden', backgroundColor: colors.chalk, borderWidth: 1, borderColor: 'rgba(18,17,16,0.15)' },
  tileLocked: { borderStyle: 'dashed', borderColor: 'rgba(18,17,16,0.25)' },
  stub: { width: 76, alignItems: 'center', justifyContent: 'center' },
  stubCircle: { width: 46, height: 46, borderRadius: 23, backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' },
  notch: { position: 'absolute', right: -8, width: 16, height: 16, borderRadius: 8, backgroundColor: colors.chalk },
  tileBody: { flex: 1, paddingHorizontal: space.md, paddingVertical: space.md, justifyContent: 'center', gap: 3 },
  tileTitle: { fontSize: 16.5, fontWeight: '800', color: colors.ink },
  panel: { backgroundColor: colors.ink, borderRadius: radius.md, padding: space.lg, paddingBottom: space.xl },
  panelHead: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  rule: { flex: 1, height: 1, backgroundColor: 'rgba(243,239,230,0.25)' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: space.xl + 8, marginTop: space.xl + 8 },
  benefit: { borderWidth: 1, borderColor: 'rgba(243,239,230,0.25)', borderRadius: 14, paddingTop: 34, paddingBottom: space.lg, paddingHorizontal: space.sm, alignItems: 'center' },
  medal: { position: 'absolute', top: -22, width: 44, height: 44, borderRadius: 22, backgroundColor: colors.brand600, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: colors.ink },
  benefitTitle: { fontSize: 17, fontWeight: '900', color: colors.chalk, textAlign: 'center' },
  benefitBody: { fontSize: 13, color: 'rgba(243,239,230,0.8)', textAlign: 'center', marginTop: 4, lineHeight: 18 },
  elite: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.ink, borderWidth: 1, borderColor: colors.brand500, borderRadius: 3, paddingHorizontal: 7, paddingVertical: 3, alignSelf: 'flex-start' },
});
