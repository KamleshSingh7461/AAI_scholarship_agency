import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { absoluteApiUrl } from '@/lib/config';
import { date, money, daysUntil } from '@/lib/format';
import type { CatalogProgram, CatalogUniversity } from '@/lib/types';
import { EligibilityTag, HeartButton } from './shortlist-ui';
import { Crest } from './crest';
import { Display, Eyebrow, Text } from './text';
import { colors, radius, shadow, space, fonts } from './theme';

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
  const left = p.applicationClosesAt ? daysUntil(p.applicationClosesAt) : null;
  const urgent = left !== null && left >= 0 && left <= 14;
  const seatsPct = p.seatsTotal ? Math.max(4, Math.round(((p.seatsLeft ?? 0) / p.seatsTotal) * 100)) : 0;
  return (
    <Pressable
      style={({ pressed }) => [st.pc, fill && st.fill, pressed && st.pressed]}
      accessibilityRole="link"
      accessibilityLabel={`${p.name}, ${p.university.name}, worth ${money(p.benefitsInr.totalValue)}`}
      onPress={() => router.push({ pathname: '/programme/[id]', params: { id: p.id } })}
    >
      <View style={st.pcTop}>
        {!hideUniversity ? (
          <>
            <View style={st.pcLogo}>{logo ? <Image source={logo} style={{ width: 30, height: 30 }} contentFit="contain" transition={200} /> : null}</View>
            <View style={{ flex: 1 }}>
              <Text style={st.uni} numberOfLines={1}>
                {p.university.name}
              </Text>
              <Text style={st.place} numberOfLines={1}>
                {[p.university.city, p.university.state].filter(Boolean).join(', ')}
              </Text>
            </View>
          </>
        ) : (
          <View style={{ flex: 1 }}>
            <View style={[st.pcStatus, !p.isOpen && { backgroundColor: colors.slate100 }]}>
              <View style={[st.pcDot, !p.isOpen && { backgroundColor: colors.slate400 }]} />
              <Text style={[st.pcStatusText, !p.isOpen && { color: colors.slate600 }]}>{p.isOpen ? 'Open now' : 'Closed'}</Text>
            </View>
          </View>
        )}
        <HeartButton p={p} size={18} />
      </View>

      <Text style={st.pcName}>{p.name}</Text>

      <View style={st.pcValueRow}>
        <View style={{ flex: 1 }}>
          <Eyebrow style={{ fontSize: 9.5 }}>Total value</Eyebrow>
          <Display size={32} color={colors.brand600} style={{ marginTop: 2 }}>
            {money(p.benefitsInr.totalValue)}
          </Display>
          <Text style={st.pcPer}>
            {money(p.benefitsInr.annualValue, 'INR', true)}/yr × {p.durationYears} years
          </Text>
        </View>
        {!hideUniversity ? (
          <View style={[st.pcStatus, !p.isOpen && { backgroundColor: colors.slate100 }]}>
            <View style={[st.pcDot, !p.isOpen && { backgroundColor: colors.slate400 }]} />
            <Text style={[st.pcStatusText, !p.isOpen && { color: colors.slate600 }]}>{p.isOpen ? 'Open' : 'Closed'}</Text>
          </View>
        ) : null}
      </View>

      <View style={st.pcChips}>
        <View style={[st.pcChip, { backgroundColor: colors.ink }]}>
          <Text style={[st.pcChipText, { color: colors.chalk }]}>{p.durationYears}-year award</Text>
        </View>
        <View style={st.pcChip}>
          <Text style={st.pcChipText}>{p.coverageType === 'FULL' ? 'Full tuition' : `${p.tuitionCoverageBps / 100}% tuition`}</Text>
        </View>
        <View style={st.pcChip}>
          <Text style={st.pcChipText}>Intake {p.academicYear}</Text>
        </View>
      </View>
      <EligibilityTag p={p} />
      {fill ? <View style={{ flex: 1 }} /> : null}

      <View style={st.pcFoot}>
        <View style={{ flex: 1 }}>
          <Text style={st.pcSeats}>
            {p.seatsLeft ?? 0} of {p.seatsTotal} seats left
          </Text>
          <View style={st.pcTrack}>
            <View style={[st.pcFill, { width: `${seatsPct}%` }]} />
          </View>
        </View>
        {left !== null && left >= 0 ? (
          <View style={[st.pcDeadline, urgent && { backgroundColor: colors.brand50 }]}>
            <Ionicons name="time-outline" size={12} color={urgent ? colors.brand700 : '#8a5a00'} />
            <Text style={[st.pcDeadlineText, urgent && { color: colors.brand700 }]}>{left === 0 ? 'Today' : `${left}d left`}</Text>
          </View>
        ) : null}
        <View style={st.pcGo}>
          <Ionicons name="arrow-forward" size={16} color={colors.chalk} />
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
      {cover ? <Image source={cover} style={st.cover} contentFit="cover" transition={250} /> : null}
      <View style={st.uniBody}>
        <View style={st.head}>
          {logo ? <Image source={logo} style={st.logoLg} contentFit="contain" transition={200} /> : <Crest name={u.name} shortName={u.shortName} size={44} />}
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
  pc: { backgroundColor: colors.chalk, borderRadius: 20, padding: space.lg, gap: space.md, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line, ...shadow },
  pcTop: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  pcLogo: { width: 42, height: 42, borderRadius: 12, backgroundColor: colors.paper, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  pcName: { fontSize: 18, lineHeight: 23, fontFamily: fonts.extrabold, color: colors.ink },
  pcValueRow: { flexDirection: 'row', alignItems: 'flex-end', gap: space.md, backgroundColor: colors.brand50, borderRadius: 14, padding: space.md },
  pcPer: { fontSize: 12.5, color: colors.slate600, marginTop: 2, fontFamily: fonts.semibold },
  pcStatus: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', backgroundColor: colors.accent50, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4 },
  pcDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.accent600 },
  pcStatusText: { fontSize: 11.5, fontFamily: fonts.extrabold, color: colors.accent700 },
  pcChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  pcChip: { backgroundColor: colors.paper, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  pcChipText: { fontSize: 12, fontFamily: fonts.bold, color: colors.ink },
  pcFoot: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingTop: space.md, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  pcSeats: { fontSize: 12, fontFamily: fonts.bold, color: colors.ink, marginBottom: 6 },
  pcTrack: { height: 6, borderRadius: 3, backgroundColor: colors.slate100, overflow: 'hidden' },
  pcFill: { height: 6, borderRadius: 3, backgroundColor: colors.accent600 },
  pcDeadline: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#fdf0cf', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 5 },
  pcDeadlineText: { fontSize: 11.5, fontFamily: fonts.extrabold, color: '#8a5a00' },
  pcGo: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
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
