import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import * as WebBrowser from 'expo-web-browser';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useAuth } from '@/auth/auth-context';
import { HOW_IT_WORKS, PROMISES } from '@/lib/company';
import { PUBLIC_SITE_URL } from '@/lib/config';
import { money } from '@/lib/format';
import type { CatalogProgram, CatalogStats, CatalogUniversity, Page } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { ProgrammeCard, UniversityCard } from '@/ui/cards';
import { Button } from '@/ui/components';
import { colors, radius, space } from '@/ui/theme';

/** Public home: what the service is, how it works, a few live scholarships and universities. No login needed. */
export default function HomeScreen() {
  const router = useRouter();
  const { status } = useAuth();
  const stats = useApi<CatalogStats>('/catalog/stats');
  const programs = useApi<Page<CatalogProgram>>('/catalog/programs', { pageSize: 3 });
  const unis = useApi<CatalogUniversity[]>('/catalog/universities');
  const refreshing = stats.refreshing || programs.refreshing || unis.refreshing;
  const featured = (unis.data ?? []).slice(0, 2);

  return (
    <ScrollView
      contentContainerStyle={st.wrap}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => (stats.refresh(), programs.refresh(), unis.refresh())} tintColor={colors.brand600} />}
    >
      <View style={st.hero}>
        <Text style={st.eyebrow}>Sports scholarships</Text>
        <Text style={st.heroTitle}>Study on a scholarship your sport earned.</Text>
        <Text style={st.heroBody}>One athlete profile. Free to apply to partner universities across India. A fee only if a scholarship is approved.</Text>
        {stats.data ? (
          <View style={st.stats}>
            <Stat value={String(stats.data.openPrograms)} label="open programmes" />
            <Stat value={String(stats.data.seatsLeft)} label="seats left" />
            <Stat value={money(stats.data.availableValueInr, 'INR', true)} label="on offer" />
          </View>
        ) : null}
        <View style={{ gap: space.sm, marginTop: space.xl }}>
          {status === 'authenticated' ? (
            <Button title="Go to my scholarship" onPress={() => router.push('/me')} />
          ) : (
            <Button title="Create your athlete profile" onPress={() => router.push('/login')} />
          )}
          <Button title="Browse scholarships" variant="secondary" onPress={() => router.push('/scholarships')} />
        </View>
      </View>

      <Section title="How it works">
        {HOW_IT_WORKS.map((s, i) => (
          <View key={s.title} style={st.step}>
            <Text style={st.stepNum}>{i + 1}</Text>
            <View style={{ flex: 1 }}>
              <Text style={st.stepTitle}>{s.title}</Text>
              <Text style={st.stepText}>{s.text}</Text>
            </View>
          </View>
        ))}
      </Section>

      {programs.data?.items.length ? (
        <Section title="Open scholarships" more={{ label: 'See all', onPress: () => router.push('/scholarships') }}>
          {programs.data.items.map((p) => (
            <ProgrammeCard key={p.id} p={p} />
          ))}
        </Section>
      ) : null}

      {featured.length ? (
        <Section title="Partner universities" more={{ label: 'See all', onPress: () => router.push('/universities') }}>
          {featured.map((u) => (
            <UniversityCard key={u.id} u={u} />
          ))}
        </Section>
      ) : null}

      <Section title="Why athletes trust the process">
        {PROMISES.map((p) => (
          <View key={p.title} style={st.promise}>
            <Text style={st.stepTitle}>{p.title}</Text>
            <Text style={st.stepText}>{p.text}</Text>
          </View>
        ))}
      </Section>

      <View style={st.links}>
        <LinkRow title="Fees, FAQs and about us" onPress={() => router.push('/about')} />
        <LinkRow title="Guides for athletes and parents" onPress={() => WebBrowser.openBrowserAsync(`${PUBLIC_SITE_URL}/guides`)} />
        <LinkRow title="Contact and support" onPress={() => router.push('/contact')} last />
      </View>
    </ScrollView>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View style={{ flex: 1 }}>
      <Text style={st.statValue}>{value}</Text>
      <Text style={st.statLabel}>{label}</Text>
    </View>
  );
}

function Section({ title, more, children }: { title: string; more?: { label: string; onPress: () => void }; children: ReactNode }) {
  return (
    <View style={{ gap: space.md }}>
      <View style={st.sectionHead}>
        <Text style={st.sectionTitle}>{title}</Text>
        {more ? (
          <Pressable onPress={more.onPress} hitSlop={8} accessibilityRole="link">
            <Text style={st.more}>{more.label} ›</Text>
          </Pressable>
        ) : null}
      </View>
      {children}
    </View>
  );
}

function LinkRow({ title, onPress, last }: { title: string; onPress: () => void; last?: boolean }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [st.linkRow, !last && st.linkBorder, pressed && { backgroundColor: colors.slate50 }]} accessibilityRole="link">
      <Text style={st.linkText}>{title}</Text>
      <Text style={st.chev}>›</Text>
    </Pressable>
  );
}

const st = StyleSheet.create({
  wrap: { padding: space.lg, gap: space.xl, paddingBottom: space.xxl },
  hero: { backgroundColor: colors.ink, borderRadius: radius.lg, padding: space.xl },
  eyebrow: { color: colors.brand500, fontSize: 12, fontWeight: '800', letterSpacing: 1.2, textTransform: 'uppercase' },
  heroTitle: { color: colors.white, fontSize: 28, fontWeight: '800', marginTop: space.sm, lineHeight: 34 },
  heroBody: { color: '#cbd5e1', fontSize: 15, lineHeight: 22, marginTop: space.md },
  stats: { flexDirection: 'row', marginTop: space.xl, gap: space.md },
  statValue: { color: '#7fdb9b', fontSize: 20, fontWeight: '800' },
  statLabel: { color: '#cbd5e1', fontSize: 12, marginTop: 2 },
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  sectionTitle: { fontSize: 20, fontWeight: '800', color: colors.ink },
  more: { fontSize: 14, fontWeight: '700', color: colors.brand700 },
  step: { flexDirection: 'row', gap: space.md, backgroundColor: colors.white, borderRadius: radius.md, borderWidth: 1, borderColor: colors.slate200, padding: space.lg },
  stepNum: { fontSize: 28, fontWeight: '800', color: colors.brand600, width: 26 },
  stepTitle: { fontSize: 16, fontWeight: '700', color: colors.ink },
  stepText: { fontSize: 14, color: colors.slate600, lineHeight: 20, marginTop: 2 },
  promise: { borderLeftWidth: 3, borderLeftColor: colors.accent600, paddingLeft: space.md },
  links: { backgroundColor: colors.white, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.slate200, overflow: 'hidden' },
  linkRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: space.lg },
  linkBorder: { borderBottomWidth: 1, borderBottomColor: colors.slate100 },
  linkText: { fontSize: 15, fontWeight: '600', color: colors.ink },
  chev: { fontSize: 22, color: colors.slate400 },
});
