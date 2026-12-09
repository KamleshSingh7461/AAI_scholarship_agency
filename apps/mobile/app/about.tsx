import { Ionicons } from '@expo/vector-icons';
import { Stack } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '@/ui/text';
import { COMPANY, FAQS, ADMIN_FEE } from '@/lib/company';
import { GUIDES, LEGAL_PAGES, openGuide, openSite } from '@/lib/links';
import { Card, Row } from '@/ui/components';
import { colors, radius, space } from '@/ui/theme';

const inr = (n: number) => `₹${n.toLocaleString('en-IN')}`;

/** About us, fees (same example as the website's pricing page), FAQs, company details and legal links. */
export default function AboutScreen() {
  const total = 400000;
  const fee = Math.round((total * ADMIN_FEE.percent) / 100);
  const gst = Math.round((fee * ADMIN_FEE.gstPercent) / 100);
  return (
    <ScrollView contentContainerStyle={st.wrap}>
      <Stack.Screen options={{ title: 'About and fees' }} />
      <Card title="About us">
        <Text style={st.body}>
          Alumni Connect India is operated by {COMPANY.legalName}, a private limited company incorporated in India on {COMPANY.incorporated} and based in
          Mumbai. We help student-athletes win sports scholarships at partner universities across India, and look after those scholarships for as long as
          the athlete studies.
        </Text>
      </Card>

      <Card title="What you pay">
        <Row label="Athlete account" value="Free" />
        <Row label="Profile review and applications" value="Free" />
        <Row label="Admin fee, only if a scholarship is approved" value={`${ADMIN_FEE.percent}% + ${ADMIN_FEE.gstPercent}% GST`} />
        <Row label="Yearly renewals" value="Free" />
        <Text style={st.note}>
          The fee is a share of the total scholarship value, paid once, online, after the university approves. The exact amount is shown on each
          scholarship before you apply. A GST tax invoice is sent for every payment.
        </Text>
        <View style={st.example}>
          <Text style={st.exampleTitle}>Example: a 4-year scholarship worth {inr(total / 4)} a year ({inr(total)} in total)</Text>
          <Row label={`Admin fee (${ADMIN_FEE.percent}%)`} value={inr(fee)} />
          <Row label={`GST (${ADMIN_FEE.gstPercent}%)`} value={inr(gst)} />
          <Row label="Total, paid once" value={inr(fee + gst)} />
        </View>
      </Card>

      <Card title="Guides for athletes and parents">
        {GUIDES.map((g, i) => (
          <Pressable key={g.slug} onPress={() => openGuide(g.slug)} style={({ pressed }) => [st.guideRow, i > 0 && st.linkBorder, pressed && { backgroundColor: colors.slate50 }]} accessibilityRole="link">
            <Ionicons name="book-outline" size={18} color={colors.brand600} />
            <Text style={st.guideText}>{g.title}</Text>
            <Ionicons name="open-outline" size={16} color={colors.slate500} />
          </Pressable>
        ))}
      </Card>

      <Card title="Questions">
        {FAQS.map((f) => (
          <Faq key={f.q} q={f.q} a={f.a} />
        ))}
      </Card>

      <Card title="Company">
        <Row label="Legal name" value={COMPANY.legalName} />
        <Row label="CIN" value={COMPANY.cin} />
        <Row label="GSTIN" value={COMPANY.gstin} />
        <Row label="Directors" value={COMPANY.directors.join(', ')} />
        <Text style={st.note}>{COMPANY.addressLines.join(', ')}</Text>
      </Card>

      <View style={st.links}>
        {LEGAL_PAGES.map((l, i) => (
          <Pressable key={l.path} onPress={() => openSite(l.path)} style={({ pressed }) => [st.linkRow, i > 0 && st.linkBorder, pressed && { backgroundColor: colors.slate50 }]} accessibilityRole="link">
            <Text style={st.linkText}>{l.title}</Text>
            <Ionicons name="open-outline" size={18} color={colors.slate500} />
          </Pressable>
        ))}
      </View>
    </ScrollView>
  );
}

function Faq({ q, a }: { q: string; a: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Pressable onPress={() => setOpen((o) => !o)} style={st.faq} accessibilityRole="button" accessibilityState={{ expanded: open }}>
      <View style={st.faqHead}>
        <Text style={st.faqQ}>{q}</Text>
        <Ionicons name={open ? 'remove' : 'add'} size={20} color={colors.ink} />
      </View>
      {open ? <Text style={st.faqA}>{a}</Text> : null}
    </Pressable>
  );
}

const st = StyleSheet.create({
  wrap: { padding: space.lg, gap: space.lg, paddingBottom: space.xxl },
  body: { fontSize: 15, lineHeight: 22, color: colors.slate700 },
  note: { fontSize: 13, lineHeight: 19, color: colors.slate500, marginTop: space.sm },
  example: { marginTop: space.md, padding: space.md, borderRadius: radius.md, backgroundColor: colors.slate50 },
  exampleTitle: { fontSize: 13, fontWeight: '700', color: colors.ink, marginBottom: 4 },
  faq: { paddingVertical: space.md, borderTopWidth: 1, borderTopColor: colors.slate100 },
  faqHead: { flexDirection: 'row', justifyContent: 'space-between', gap: space.md },
  faqQ: { flex: 1, fontSize: 15, fontWeight: '700', color: colors.ink },
  faqA: { fontSize: 14, lineHeight: 20, color: colors.slate600, marginTop: space.sm },
  links: { backgroundColor: colors.white, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.slate200, overflow: 'hidden' },
  linkRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: space.lg },
  linkBorder: { borderTopWidth: 1, borderTopColor: colors.slate100 },
  linkText: { fontSize: 15, fontWeight: '600', color: colors.ink },
  guideRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: space.md },
  guideText: { flex: 1, fontSize: 14.5, lineHeight: 20, fontWeight: '600', color: colors.ink },
  chev: { fontSize: 20, color: colors.slate400 },
});
