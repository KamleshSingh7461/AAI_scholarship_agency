import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@/auth/auth-context';
import { HOW_IT_WORKS, PROMISES } from '@/lib/company';
import { PUBLIC_SITE_URL } from '@/lib/config';
import { money } from '@/lib/format';
import { openSite } from '@/lib/links';
import type { CatalogProgram, CatalogStats, CatalogUniversity, Page } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { ProgrammeCard, UniversityCard } from '@/ui/cards';
import { Button, NavRow } from '@/ui/components';
import { Display, Eyebrow, Text } from '@/ui/text';
import { colors, radius, shadow, space } from '@/ui/theme';

const LOGO = require('../../assets/icon.png');

/** Public home: what the service is, how it works, a few live scholarships and universities. No login needed. */
export default function HomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { status } = useAuth();
  const stats = useApi<CatalogStats>('/catalog/stats');
  const programs = useApi<Page<CatalogProgram>>('/catalog/programs', { pageSize: 3 });
  const unis = useApi<CatalogUniversity[]>('/catalog/universities');
  const refreshing = stats.refreshing || programs.refreshing || unis.refreshing;
  const featured = (unis.data ?? []).slice(0, 2);

  return (
    <ScrollView
      style={{ backgroundColor: colors.paper }}
      contentContainerStyle={[st.wrap, { paddingTop: insets.top + space.sm }]}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => (stats.refresh(), programs.refresh(), unis.refresh())} tintColor={colors.brand600} />}
    >
      <View style={st.topbar}>
        <Image source={LOGO} style={st.logo} contentFit="contain" accessibilityIgnoresInvertColors />
        <View style={{ flex: 1 }}>
          <Text style={st.brand}>Alumni Connect India</Text>
          <Eyebrow style={{ fontSize: 10 }}>Sports scholarships</Eyebrow>
        </View>
        <Pressable onPress={() => router.push('/contact')} hitSlop={10} accessibilityRole="button" accessibilityLabel="Contact and support" style={st.iconBtn}>
          <Ionicons name="help-circle-outline" size={26} color={colors.ink} />
        </Pressable>
      </View>

      <View style={st.hero}>
        <Eyebrow color={colors.brand400}>Race day starts here</Eyebrow>
        <Display size={44} color={colors.chalk} style={{ marginTop: space.md }}>
          Study on a scholarship your sport earned.
        </Display>
        <Text style={st.heroBody}>One athlete profile. Free to apply to partner universities across India. A fee only if a scholarship is approved.</Text>
        <View style={st.scoreboard}>
          <Score value={stats.data ? String(stats.data.openPrograms) : '–'} label="Open programmes" color={colors.accent300} />
          <Score value={stats.data ? String(stats.data.seatsLeft) : '–'} label="Seats left" color={colors.chalk} />
          <Score value={stats.data ? money(stats.data.availableValueInr, 'INR', true) : '–'} label="On offer" color={colors.gold} last />
        </View>
        <View style={{ gap: space.sm, marginTop: space.xl }}>
          {status === 'authenticated' ? (
            <Button title="Go to my scholarship" icon="arrow-forward" onPress={() => router.push('/me')} />
          ) : (
            <Button title="Create your athlete profile" icon="arrow-forward" onPress={() => router.push('/login')} />
          )}
          <Pressable onPress={() => router.push('/scholarships')} style={({ pressed }) => [st.heroLink, pressed && { opacity: 0.7 }]} accessibilityRole="link">
            <Text style={st.heroLinkText}>Browse scholarships</Text>
            <Ionicons name="arrow-forward" size={16} color={colors.chalk} />
          </Pressable>
        </View>
      </View>

      <Section title="How it works" eyebrow="Five steps">
        <View style={st.steps}>
          {HOW_IT_WORKS.map((s, i) => (
            <View key={s.title} style={[st.step, i > 0 && st.stepRule]}>
              <Display size={40} color={colors.brand600} style={{ width: 36 }}>
                {i + 1}
              </Display>
              <View style={{ flex: 1 }}>
                <Text style={st.stepTitle}>{s.title}</Text>
                <Text style={st.stepText}>{s.text}</Text>
              </View>
            </View>
          ))}
        </View>
      </Section>

      {programs.data?.items.length ? (
        <Section title="Open now" eyebrow="Scholarships" more={{ label: 'See all', onPress: () => router.push('/scholarships') }}>
          {programs.data.items.map((p) => (
            <ProgrammeCard key={p.id} p={p} />
          ))}
        </Section>
      ) : null}

      {featured.length ? (
        <Section title="Partner universities" eyebrow="Where you could study" more={{ label: 'See all', onPress: () => router.push('/universities') }}>
          {featured.map((u) => (
            <UniversityCard key={u.id} u={u} />
          ))}
        </Section>
      ) : null}

      <Section title="Why athletes trust us" eyebrow="Our promises">
        <View style={{ gap: space.lg }}>
          {PROMISES.map((p) => (
            <View key={p.title} style={st.promise}>
              <Text style={st.stepTitle}>{p.title}</Text>
              <Text style={st.stepText}>{p.text}</Text>
            </View>
          ))}
        </View>
      </Section>

      <View style={st.links}>
        <NavRow first icon="pricetag-outline" title="Fees, FAQs and about us" onPress={() => router.push('/about')} />
        <NavRow icon="book-outline" title="Guides for athletes and parents" sub="On our website" onPress={() => openSite('/guides')} />
        <NavRow icon="chatbubbles-outline" title="Contact and support" onPress={() => router.push('/contact')} />
      </View>
      <Text style={st.footer}>Alumni Connect India Private Limited · {PUBLIC_SITE_URL.replace(/^https?:\/\//, '')}</Text>
    </ScrollView>
  );
}

function Score({ value, label, color, last }: { value: string; label: string; color: string; last?: boolean }) {
  return (
    <View style={[st.score, !last && st.scoreRule]}>
      <Display size={30} color={color}>
        {value}
      </Display>
      <Eyebrow color={colors.onInkMuted} style={{ fontSize: 9.5, marginTop: 6 }}>
        {label}
      </Eyebrow>
    </View>
  );
}

function Section({ title, eyebrow, more, children }: { title: string; eyebrow?: string; more?: { label: string; onPress: () => void }; children: ReactNode }) {
  return (
    <View style={{ gap: space.md }}>
      <View style={st.sectionHead}>
        <View style={{ flex: 1 }}>
          {eyebrow ? <Eyebrow color={colors.brand600}>{eyebrow}</Eyebrow> : null}
          <Display size={30} style={{ marginTop: 4 }}>
            {title}
          </Display>
        </View>
        {more ? (
          <Pressable onPress={more.onPress} hitSlop={10} accessibilityRole="link" style={st.more}>
            <Text style={st.moreText}>{more.label}</Text>
            <Ionicons name="arrow-forward" size={14} color={colors.ink} />
          </Pressable>
        ) : null}
      </View>
      {children}
    </View>
  );
}

const st = StyleSheet.create({
  wrap: { paddingHorizontal: space.lg, gap: space.xxl, paddingBottom: space.xxl },
  topbar: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  logo: { width: 40, height: 40, borderRadius: radius.sm },
  brand: { fontSize: 16, fontWeight: '800', color: colors.ink },
  iconBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  hero: { backgroundColor: colors.ink, borderRadius: radius.md, padding: space.xl, marginTop: -space.md, ...shadow },
  heroBody: { color: colors.onInkMuted, fontSize: 15, lineHeight: 22, marginTop: space.md },
  scoreboard: { flexDirection: 'row', marginTop: space.xl, borderTopWidth: 1, borderBottomWidth: 1, borderColor: 'rgba(243,239,230,0.12)' },
  score: { flex: 1, paddingVertical: space.md, paddingRight: space.sm },
  scoreRule: { borderRightWidth: 1, borderRightColor: 'rgba(243,239,230,0.12)', marginRight: space.md },
  heroLink: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 44 },
  heroLinkText: { color: colors.chalk, fontSize: 15, fontWeight: '700' },
  sectionHead: { flexDirection: 'row', alignItems: 'flex-end', gap: space.md, borderBottomWidth: 2, borderBottomColor: colors.ink, paddingBottom: space.sm },
  more: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingBottom: 4 },
  moreText: { fontSize: 14, fontWeight: '700', color: colors.ink },
  steps: { backgroundColor: colors.chalk, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line, ...shadow },
  step: { flexDirection: 'row', gap: space.md, padding: space.lg },
  stepRule: { borderTopWidth: 1, borderTopColor: 'rgba(18,17,16,0.12)', borderStyle: 'dashed' },
  stepTitle: { fontSize: 16, fontWeight: '800', color: colors.ink },
  stepText: { fontSize: 14, color: colors.slate600, lineHeight: 20, marginTop: 3 },
  promise: { borderLeftWidth: 4, borderLeftColor: colors.accent600, paddingLeft: space.md },
  links: { backgroundColor: colors.chalk, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line, overflow: 'hidden', ...shadow },
  footer: { fontSize: 12, color: colors.slate500, textAlign: 'center' },
});
