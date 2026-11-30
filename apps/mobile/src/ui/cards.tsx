import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { absoluteApiUrl } from '@/lib/config';
import { date, money } from '@/lib/format';
import type { CatalogProgram, CatalogUniversity } from '@/lib/types';
import { EligibilityTag, HeartButton } from './shortlist-ui';
import { Display, Eyebrow, Text } from './text';
import { colors, radius, shadow, space } from './theme';

// Cards navigate with router.push rather than <Link asChild>: its Slot drops a function `style`.

/** Seats meter: a row of small blocks, filled for seats already taken. */
export function SeatsMeter({ left, total }: { left: number | null; total: number | null }) {
  if (left === null || !total) return null;
  const blocks = Math.min(total, 20);
  const filled = Math.round(((total - left) / total) * blocks);
  return (
    <View style={{ gap: 6 }}>
      <View style={st.meter}>
        {Array.from({ length: blocks }, (_, i) => (
          <View key={i} style={[st.meterBlock, i < filled && { backgroundColor: colors.ink }]} />
        ))}
      </View>
      <Eyebrow color={left <= 3 ? colors.brand700 : colors.slate500}>
        {left} of {total} seats left
      </Eyebrow>
    </View>
  );
}

/** "Race bib" programme card, like the portals: red band with the total value, then the programme. */
export function ProgrammeCard({ p, hideUniversity, fill }: { p: CatalogProgram; hideUniversity?: boolean; fill?: boolean }) {
  const router = useRouter();
  const logo = absoluteApiUrl(p.university.logoUrl);
  return (
    <Pressable
      style={({ pressed }) => [st.bib, fill && st.fill, pressed && st.pressed]}
      accessibilityRole="link"
      accessibilityLabel={`${p.name}, ${p.university.name}, worth ${money(p.benefitsInr.totalValue)}`}
      onPress={() => router.push({ pathname: '/programme/[id]', params: { id: p.id } })}
    >
      <View style={st.band}>
        <View style={{ flex: 1 }}>
          <Eyebrow color="rgba(255,253,248,0.8)">Total scholarship value</Eyebrow>
          <Display size={34} color={colors.chalk} style={{ marginTop: 6 }}>
            {money(p.benefitsInr.totalValue)}
          </Display>
          <Text style={st.bandSub}>
            {money(p.benefitsInr.annualValue)} × {p.durationYears} years
          </Text>
        </View>
        <View style={{ alignItems: 'flex-end', gap: space.sm }}>
          <View style={[st.openTag, !p.isOpen && { backgroundColor: 'rgba(18,17,16,0.4)' }]}>
            <Text style={st.openTagText}>{p.isOpen ? 'Open' : 'Closed'}</Text>
          </View>
          <HeartButton p={p} onDark size={20} />
        </View>
      </View>
      <View style={st.body}>
        {!hideUniversity ? (
          <View style={st.head}>
            {logo ? <Image source={logo} style={st.logo} contentFit="contain" transition={200} /> : <View style={st.logo} />}
            <View style={{ flex: 1 }}>
              <Text style={st.uni} numberOfLines={1}>
                {p.university.name}
              </Text>
              <Text style={st.place} numberOfLines={1}>
                {[p.university.city, p.university.state].filter(Boolean).join(', ')}
              </Text>
            </View>
          </View>
        ) : null}
        <Text style={st.name}>{p.name}</Text>
        <View style={st.chips}>
          <Chip text={`${p.durationYears}-year award`} dark />
          <Chip text={p.coverageType === 'FULL' ? 'Full tuition' : `${p.tuitionCoverageBps / 100}% tuition`} />
          <Chip text={`Intake ${p.academicYear}`} />
        </View>
        <EligibilityTag p={p} />
      </View>
      {fill ? <View style={{ flex: 1 }} /> : null}
      <View style={st.stub}>
        <SeatsMeter left={p.seatsLeft} total={p.seatsTotal} />
        <View style={st.stubRow}>
          <Eyebrow>{p.applicationClosesAt ? `Apply by ${date(p.applicationClosesAt)}` : 'Open for applications'}</Eyebrow>
          <Ionicons name="arrow-forward" size={18} color={colors.ink} />
        </View>
      </View>
    </Pressable>
  );
}

export function Chip({ text, dark }: { text: string; dark?: boolean }) {
  return (
    <View style={[st.chip, dark && { backgroundColor: colors.ink, borderColor: colors.ink }]}>
      <Text style={[st.chipText, dark && { color: colors.chalk }]}>{text}</Text>
    </View>
  );
}

export function UniversityCard({ u, fill }: { u: CatalogUniversity; fill?: boolean }) {
  const router = useRouter();
  const cover = absoluteApiUrl(u.coverImageUrl);
  const logo = absoluteApiUrl(u.logoUrl);
  return (
    <Pressable
      style={({ pressed }) => [st.card, fill && st.fill, pressed && st.pressed]}
      accessibilityRole="link"
      accessibilityLabel={`${u.name}, ${u.openPrograms} open programmes`}
      onPress={() => router.push({ pathname: '/university/[slug]', params: { slug: u.slug } })}
    >
      {cover ? <Image source={cover} style={st.cover} contentFit="cover" transition={250} /> : <View style={[st.cover, { backgroundColor: colors.ink }]} />}
      <View style={st.uniBody}>
        <View style={st.head}>
          {logo ? <Image source={logo} style={st.logoLg} contentFit="contain" transition={200} /> : null}
          <View style={{ flex: 1 }}>
            <Text style={st.uniName}>{u.name}</Text>
            <Text style={st.place}>{[u.city, u.state].filter(Boolean).join(', ')}</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.slate400} />
        </View>
        {u.tagline ? <Text style={st.tagline}>“{u.tagline}”</Text> : null}
        <View style={st.statsRow}>
          <MiniStat value={String(u.openPrograms)} label={u.openPrograms === 1 ? 'open programme' : 'open programmes'} />
          {u.sportsOffered.length ? <MiniStat value={String(u.sportsOffered.length)} label="sports" /> : null}
          {u.establishedYear ? <MiniStat value={String(u.establishedYear)} label="established" /> : null}
        </View>
      </View>
    </Pressable>
  );
}

function MiniStat({ value, label }: { value: string; label: string }) {
  return (
    <View style={{ flex: 1 }}>
      <Display size={26}>{value}</Display>
      <Eyebrow style={{ marginTop: 2, fontSize: 10 }}>{label}</Eyebrow>
    </View>
  );
}

const st = StyleSheet.create({
  pressed: { opacity: 0.92, transform: [{ scale: 0.985 }] },
  fill: { flex: 1 },
  bib: { backgroundColor: colors.chalk, borderRadius: radius.lg, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line, ...shadow },
  band: { backgroundColor: colors.brand600, paddingHorizontal: space.lg, paddingTop: space.lg, paddingBottom: space.md, flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  bandSub: { color: 'rgba(255,253,248,0.85)', fontSize: 13, marginTop: 4 },
  openTag: { backgroundColor: 'rgba(255,253,248,0.18)', borderRadius: radius.xs, paddingHorizontal: 8, paddingVertical: 4 },
  openTagText: { color: colors.chalk, fontSize: 11, fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase' },
  body: { padding: space.lg, gap: space.md },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  logo: { width: 36, height: 36, borderRadius: radius.sm, backgroundColor: colors.paper },
  logoLg: { width: 44, height: 44, borderRadius: radius.sm, backgroundColor: colors.chalk },
  uni: { fontSize: 14, fontWeight: '700', color: colors.ink },
  place: { fontSize: 12.5, color: colors.slate500, marginTop: 1 },
  name: { fontSize: 19, fontWeight: '800', color: colors.ink, lineHeight: 24 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { borderWidth: 1, borderColor: 'rgba(18,17,16,0.3)', borderRadius: radius.xs, paddingHorizontal: 8, paddingVertical: 4 },
  chipText: { fontSize: 12, fontWeight: '600', color: colors.ink },
  stub: { borderTopWidth: 1.5, borderTopColor: 'rgba(18,17,16,0.18)', borderStyle: 'dashed', paddingHorizontal: space.lg, paddingVertical: space.md, gap: space.md },
  stubRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  meter: { flexDirection: 'row', gap: 2 },
  meterBlock: { flex: 1, height: 6, backgroundColor: 'rgba(18,17,16,0.12)' },
  card: { backgroundColor: colors.chalk, borderRadius: radius.lg, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line, ...shadow },
  cover: { width: '100%', height: 150, backgroundColor: colors.paper2 },
  uniBody: { padding: space.lg, gap: space.md },
  uniName: { fontSize: 17, fontWeight: '800', color: colors.ink },
  tagline: { fontSize: 14, color: colors.slate600, fontStyle: 'italic' },
  statsRow: { flexDirection: 'row', gap: space.md, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: space.md },
});
