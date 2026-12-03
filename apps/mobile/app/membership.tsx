import { Ionicons } from '@expo/vector-icons';
import { Stack, useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef } from 'react';
import { Pressable, RefreshControl, ScrollView, Share, StyleSheet, View } from 'react-native';
import { date } from '@/lib/format';
import { openDocument } from '@/lib/upload';
import { useApi } from '@/lib/use-api';
import { PayButton } from '@/payments/pay-button';
import { Card, ErrorState, Loader, Notice, Row } from '@/ui/components';
import { Display, Eyebrow, Text } from '@/ui/text';
import { inr, num, type MembershipView } from '@/membership/promo';
import { colors, radius, shadow, space } from '@/ui/theme';


/** Athlete membership: perks, price (GST included), buy or renew in the app, FGSN coupon and GST tax invoices. */
export default function MembershipScreen() {
  const router = useRouter();
  const q = useApi<MembershipView>('/marketing/membership');
  // Coming back from the payment screen: show the new membership straight away.
  const first = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (first.current) {
        first.current = false;
        return;
      }
      void q.refresh();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []),
  );

  if (q.loading && !q.data) return <Loader label="Loading membership" />;
  const m = q.data;
  if (!m) return <ErrorState message={q.error?.message ?? 'Could not load your membership.'} onRetry={q.reload} />;

  const lim = m.limits;
  const without = [
    lim.nonMemberUniversities !== null ? `${lim.nonMemberUniversities} universit${lim.nonMemberUniversities === 1 ? 'y' : 'ies'}` : null,
    lim.nonMemberOpenApplications !== null ? `${lim.nonMemberOpenApplications} open application${lim.nonMemberOpenApplications === 1 ? '' : 's'}` : null,
  ]
    .filter(Boolean)
    .join(' and ');
  const rows: [string, string, string][] = [
    ['Universities', lim.nonMemberUniversities !== null ? String(lim.nonMemberUniversities) : 'Unlimited', 'Unlimited'],
    ['Open applications', lim.nonMemberOpenApplications !== null ? String(lim.nonMemberOpenApplications) : 'Standard', 'Unlimited'],
    ['Seen by universities', 'After members', 'First'],
    ['Welcome ACI Coins', '—', num(m.welcomeCoins)],
    ['FGSN Learn coupon', '—', 'Yes'],
    ['Scholarship alerts', 'Standard', 'First'],
    ['Support', 'Standard', 'Priority'],
  ];
  const perks: [keyof typeof Ionicons.glyphMap, string, string][] = [
    ['school-outline', 'Unlimited universities', without ? `Apply to as many as you like. Without a membership: ${without}.` : 'Apply to as many universities as you like.'],
    ['trending-up-outline', 'Priority with universities', 'Your applications are shown first when universities review athletes.'],
    ['notifications-outline', 'Scholarships first', 'Hear about new scholarships you qualify for before everyone else.'],
    ['sparkles-outline', `${num(m.welcomeCoins)} ACI Coins`, 'A welcome reward, credited once your profile is complete.'],
    ['pricetag-outline', 'FGSN Learn coupon', 'Your own discount coupon for courses on FGSN Learn.'],
    ['chatbubbles-outline', 'Priority support', 'Your questions go to the front of the queue.'],
  ];

  return (
    <ScrollView contentContainerStyle={st.wrap} refreshControl={<RefreshControl refreshing={q.refreshing} onRefresh={q.refresh} tintColor={colors.brand600} />}>
      <Stack.Screen options={{ title: 'Membership' }} />

      <View style={st.hero}>
        <Eyebrow color={colors.onInkMuted}>Athlete membership</Eyebrow>
        <Display size={40} color={colors.chalk} style={{ marginTop: space.sm }}>
          {m.member ? 'You are a member.' : 'Get seen first. Apply everywhere.'}
        </Display>
        <Text style={st.heroText}>
          {m.member && m.current?.endsAt
            ? `${m.current.membershipNo}, valid until ${date(m.current.endsAt)}. Your applications are shown first.`
            : `One year for ${inr(m.price.amountInr)}, GST included (about ${inr(Math.round(m.price.amountInr / 12))} a month).`}
        </Text>
      </View>

      {m.member && !m.profileComplete && m.welcomeCoins > 0 ? (
        <Notice tone="amber" title={`Your ${num(m.welcomeCoins)} welcome coins are waiting`}>
          They are credited as soon as your athlete profile is complete.
        </Notice>
      ) : null}

      {m.member && m.current ? (
        <Card title="Your membership">
          <Row label="Number" value={m.current.membershipNo} />
          <Row label="Valid" value={`${date(m.current.startsAt)} – ${date(m.current.endsAt)}`} />
          {m.upcoming ? <Row label="Next year" value={`until ${date(m.upcoming.endsAt)}`} /> : null}
          <Row
            label="ACI Coins"
            value={
              <Pressable onPress={() => router.push('/rewards')} hitSlop={8} accessibilityRole="link">
                <Text style={st.link}>{num(m.coins)}</Text>
              </Pressable>
            }
            last
          />
          {m.current.couponCode ? (
            <Pressable
              onPress={() => Share.share({ message: m.current!.couponCode! })}
              style={({ pressed }) => [st.coupon, pressed && { opacity: 0.85 }]}
              accessibilityRole="button"
              accessibilityLabel={`FGSN Learn coupon ${m.current.couponCode}. Share or copy`}
            >
              <View style={{ flex: 1 }}>
                <Eyebrow>FGSN Learn coupon</Eyebrow>
                <Text style={st.couponCode} selectable>
                  {m.current.couponCode}
                </Text>
              </View>
              <Ionicons name="copy-outline" size={20} color={colors.ink} />
            </Pressable>
          ) : null}
        </Card>
      ) : null}

      <View style={st.perks}>
        {perks.map(([icon, title, body]) => (
          <View key={title} style={st.perk}>
            <Ionicons name={icon} size={20} color={colors.brand600} />
            <Text style={st.perkTitle}>{title}</Text>
            <Text style={st.perkBody}>{body}</Text>
          </View>
        ))}
      </View>

      <View style={st.table}>
        <View style={[st.tr, { backgroundColor: colors.ink }]}>
          <Text style={[st.td, st.th, { flex: 1.6, color: colors.chalk }]}>What you get</Text>
          <Text style={[st.td, st.th, { color: colors.onInkMuted, textAlign: 'center' }]}>Free</Text>
          <Text style={[st.td, st.th, { backgroundColor: colors.gold, textAlign: 'center' }]}>★ Member</Text>
        </View>
        {rows.map(([label, free, member], i) => (
          <View key={label} style={[st.tr, i > 0 && st.invRule]}>
            <Text style={[st.td, { flex: 1.6 }]}>{label}</Text>
            <Text style={[st.td, { color: colors.slate500, textAlign: 'center' }]}>{free}</Text>
            <Text style={[st.td, st.memberCell]}>{member}</Text>
          </View>
        ))}
      </View>

      <Card title={m.member ? 'Renew' : 'Become a member'}>
        <Display size={38}>{inr(m.price.amountInr)}</Display>
        <Text style={st.muted}>
          for {m.price.durationMonths} months · includes {inr(m.price.gstInr)} GST ({m.price.gstPercent}%)
        </Text>
        {m.canBuy ? (
          <PayButton kind="membership" title={m.member ? 'Renew for another year' : 'Pay and become a member'} amount={Math.round(m.price.amountInr * 100)} style={{ marginTop: space.lg }} />
        ) : (
          <Text style={[st.muted, { marginTop: space.md }]}>{m.buyBlockedReason}</Text>
        )}
        <Text style={st.small}>A GST tax invoice is emailed to you after you pay and kept here. A renewal starts when your current year ends.</Text>
      </Card>

      {m.invoices.length ? (
        <Card title="Tax invoices">
          {m.invoices.map((i, idx) => (
            <View key={i.membershipId} style={[st.invRow, idx > 0 && st.invRule]}>
              <View style={{ flex: 1 }}>
                <Text style={st.invNo}>{i.invoiceNo ?? i.membershipNo}</Text>
                <Text style={st.small}>
                  {date(i.paidAt)} · {inr(i.amountInr)}
                  {i.status === 'REFUNDED' ? ' · refunded' : ''}
                </Text>
              </View>
              {i.invoiceDocumentId ? (
                <Pressable onPress={() => openDocument(i.invoiceDocumentId!)} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Open tax invoice ${i.invoiceNo ?? ''}`}>
                  <Text style={st.link}>Open</Text>
                </Pressable>
              ) : (
                <Text style={st.small}>Being prepared</Text>
              )}
            </View>
          ))}
        </Card>
      ) : null}
    </ScrollView>
  );
}

const st = StyleSheet.create({
  wrap: { padding: space.lg, gap: space.lg, paddingBottom: space.xxl * 3 },
  hero: { backgroundColor: colors.ink, borderRadius: radius.md, padding: space.xl, ...shadow },
  heroText: { color: 'rgba(255,253,248,0.85)', fontSize: 15, lineHeight: 22, marginTop: space.md },
  perks: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  perk: { width: '48.5%', backgroundColor: colors.chalk, borderRadius: radius.lg, padding: space.md, gap: 4, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  perkTitle: { fontSize: 14.5, fontWeight: '800', color: colors.ink, marginTop: 2 },
  perkBody: { fontSize: 12.5, color: colors.slate600, lineHeight: 17 },
  muted: { fontSize: 14, color: colors.slate600, marginTop: 2 },
  small: { fontSize: 12.5, color: colors.slate500, lineHeight: 18, marginTop: space.sm },
  link: { fontSize: 14.5, fontWeight: '800', color: colors.brand700, textDecorationLine: 'underline' },
  coupon: { flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: colors.slate100, borderRadius: radius.md, padding: space.md, marginTop: space.md },
  couponCode: { fontSize: 20, fontWeight: '900', color: colors.ink, letterSpacing: 1.5, marginTop: 2 },
  invRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.sm },
  invRule: { borderTopWidth: 1, borderTopColor: colors.line },
  table: { borderWidth: 2, borderColor: colors.ink, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.chalk },
  tr: { flexDirection: 'row', alignItems: 'stretch' },
  td: { flex: 1, fontSize: 13, color: colors.ink, paddingHorizontal: space.sm, paddingVertical: space.sm + 2 },
  th: { fontWeight: '800' },
  memberCell: { textAlign: 'center', fontWeight: '800', backgroundColor: 'rgba(244,198,90,0.14)' },
  invNo: { fontSize: 15, fontWeight: '800', color: colors.ink },
});
