import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { COMPANY } from '@/lib/company';
import { callSupport } from '@/lib/links';
import { Display, Eyebrow, Text, TextInput } from '@/ui/text';
import { colors, fonts, radius, space } from '@/ui/theme';
import { haptic } from '@/ui/toast';

/*
 * The public website's homepage sections, for the app (apps/web-public/app/page.tsx and components/home/athlete-card.tsx):
 * the SGFI band, the "build your athlete card" sign-up, who is behind the cards, and the closing call. Keep the copy in
 * step with the website.
 */

const SGFI_LOGO = require('../../assets/sgfi-logo.jpg');
/** The LPU campus photo the website uses behind its hero: the app's hero background whenever no university has its own. */
export const CAMPUS_PHOTO = require('../../assets/hero-campus.jpg');
export const HERO_RED = '#9b1c24';

/**
 * Campus photo behind the top of a screen: a light dark scrim so white text reads, the photo itself left clear, and
 * the brand red only where the photo ends.
 */
export function CampusBackdrop({ height = 560, source = CAMPUS_PHOTO }: { height?: number; source?: unknown }) {
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, height }}>
      <Image source={source as never} style={StyleSheet.absoluteFill} contentFit="cover" transition={300} />
      <LinearGradient
        colors={['rgba(18,17,16,0.55)', 'rgba(18,17,16,0.4)', 'rgba(18,17,16,0.3)', 'rgba(155,28,36,0.45)', HERO_RED]}
        locations={[0, 0.35, 0.65, 0.85, 1]}
        style={StyleSheet.absoluteFill}
      />
    </View>
  );
}
const SPORTS = ['Cricket', 'Football', 'Athletics', 'Kabaddi', 'Hockey', 'Badminton', 'Wrestling', 'Volleyball', 'Basketball', 'Other'];
const LEVELS = ['District', 'State', 'National', 'International'];
const AGES = ['16', '17', '18', '19', '20+'];
export const INTAKE = '2027–28';

/** "Supported by the School Games Federation of India (SGFI)" strip. */
export function SgfiBand({ style }: { style?: object }) {
  return (
    <View style={[st.band, style]}>
      <Image source={SGFI_LOGO} style={st.bandLogo} contentFit="cover" accessibilityIgnoresInvertColors />
      <Text style={st.bandText}>Supported by the School Games Federation of India (SGFI)</Text>
    </View>
  );
}

/**
 * Build your athlete card: tap sport, level and age, then send it with your mobile number (login sends the code at
 * once). Signed-in athletes get "Go to my dashboard" instead of the number.
 */
export function AthleteCardHero({ authed, onExplore, heading = true, flat = false }: { authed: boolean; onExplore?: () => void; heading?: boolean; flat?: boolean }) {
  const router = useRouter();
  const [sport, setSport] = useState('');
  const [level, setLevel] = useState('');
  const [age, setAge] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState<string | null>(null);
  const digits = phone.replace(/\D/g, '').replace(/^(91|0)(?=\d{10}$)/, '');
  const pct = Math.round(([sport, level, age, digits.length === 10 ? 'x' : ''].filter(Boolean).length / 4) * 100);

  const submit = () => {
    if (!/^[6-9]\d{9}$/.test(digits)) {
      setError('Enter your 10-digit mobile number.');
      haptic('error');
      return;
    }
    setError(null);
    haptic('select');
    router.push({ pathname: '/login', params: { phone: digits, from: 'home card' } });
  };

  return (
    <View style={[st.heroWrap, flat && st.heroFlat]}>
      {heading ? (
        <>
          <Eyebrow color={colors.chalk}>{`${INTAKE} intake · registering now`}</Eyebrow>
          <Display size={34} color={colors.chalk} style={{ marginTop: space.sm, lineHeight: 34 }}>
            Build your athlete card. <Text style={{ color: colors.gold, fontFamily: fonts.display }}>Universities pick from the cards.</Text>
          </Display>
        </>
      ) : null}
      <Text style={[st.heroLead, !heading && { marginTop: 0 }]}>Up to 100% sports scholarships. Free to build, free to send.</Text>
      <Text style={st.hindi}>अपना कार्ड बनाइए, यूनिवर्सिटी चुनेंगी।</Text>

      <View style={st.cardFrame}>
        <View style={st.card}>
          <View style={st.cardTop}>
            <Eyebrow color={colors.brand700}>ACI athlete card</Eyebrow>
            <Eyebrow color={colors.slate500}>{INTAKE}</Eyebrow>
          </View>
          <View style={st.sportPanel}>
            <Display size={30} color={colors.chalk} numberOfLines={1} style={{ flex: 1 }}>
              {sport || 'Sport'}
            </Display>
            <Text style={st.panelSide}>{`${level || 'Level'}\n${age ? `Age ${age}` : 'Age'}`}</Text>
          </View>

          <Chips label="1 · Your sport" items={SPORTS} value={sport} onPick={setSport} />
          <Chips label="2 · Your best level" items={LEVELS} value={level} onPick={setLevel} />
          <Chips label="3 · Your age" items={AGES} value={age} onPick={setAge} />

          <View style={st.readyRow}>
            <Text style={st.ready}>Card ready</Text>
            <Text style={[st.ready, { color: colors.brand700 }]}>{`${pct}%${pct < 100 && digits.length !== 10 ? ' · add your number' : ''}`}</Text>
          </View>
          <View style={st.track}>
            <View style={[st.fill, { width: `${pct}%` }]} />
          </View>

          {authed ? (
            <Pressable onPress={() => router.navigate('/me')} style={st.send} accessibilityRole="button">
              <Text style={st.sendText}>Go to my dashboard</Text>
              <Ionicons name="arrow-forward" size={18} color="#ffffff" />
            </Pressable>
          ) : (
            <>
              <Text style={st.phoneLabel}>4 · Your mobile number</Text>
              <View style={st.phoneRow}>
                <View style={st.cc}>
                  <Text style={st.ccText}>+91</Text>
                </View>
                <TextInput
                  style={[st.phoneInput, !!error && { borderColor: colors.brand600 }]}
                  value={phone}
                  onChangeText={(v) => (setPhone(v.replace(/[^\d ]/g, '').slice(0, 14)), setError(null))}
                  placeholder="98765 43210"
                  placeholderTextColor="rgba(18,17,16,0.35)"
                  keyboardType="phone-pad"
                  autoComplete="tel"
                  textContentType="telephoneNumber"
                  returnKeyType="send"
                  onSubmitEditing={submit}
                  accessibilityLabel="Your mobile number"
                />
              </View>
              {error ? <Text style={st.error}>{error}</Text> : null}
              <Pressable onPress={submit} style={({ pressed }) => [st.send, pressed && { opacity: 0.9 }]} accessibilityRole="button">
                <Text style={st.sendText}>Send my card to universities</Text>
              </Pressable>
              <Text style={st.small}>We send a 6-digit code on WhatsApp. No password, no fee to apply.</Text>
            </>
          )}
        </View>
      </View>

      {!authed ? (
        <Text style={st.notReady}>
          Not ready yet?{' '}
          <Text style={st.notReadyLink} onPress={() => router.push('/start')} accessibilityRole="link">
            See your matches in 30 seconds
          </Text>
        </Text>
      ) : null}
      {onExplore ? (
        <Pressable onPress={onExplore} hitSlop={10} style={{ alignSelf: 'center', marginTop: space.md }} accessibilityRole="button">
          <Text style={st.explore}>Explore scholarships first</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function Chips({ label, items, value, onPick }: { label: string; items: string[]; value: string; onPick: (v: string) => void }) {
  return (
    <View style={{ marginTop: space.md }} accessibilityRole="radiogroup" accessibilityLabel={label}>
      <Text style={st.chipLabel}>{label}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingRight: space.md }} style={{ marginRight: -space.md }}>
        {items.map((it) => {
          const on = value === it;
          return (
            <Pressable key={it} onPress={() => (haptic('select'), onPick(it))} style={[st.chip, on && st.chipOn]} accessibilityRole="radio" accessibilityState={{ selected: on }}>
              <Text style={[st.chipText, on && { color: '#ffffff' }]}>{it}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

/** "Who is behind the cards": the federation that supports us, the company and its directors. */
export function WhoIsBehind() {
  return (
    <View style={{ gap: space.md }}>
      <View>
        <Eyebrow color={colors.brand600}>Who is behind the cards</Eyebrow>
        <Display size={28} style={{ marginTop: 6 }}>
          A real federation. Named.
        </Display>
      </View>
      <View style={st.fedCard}>
        <Eyebrow color={colors.gold}>Supported by</Eyebrow>
        <View style={st.fedRow}>
          <Image source={SGFI_LOGO} style={st.fedLogo} contentFit="cover" accessibilityIgnoresInvertColors />
          <Text style={st.fedName}>School Games Federation of India</Text>
        </View>
      </View>
      <View>
        <Eyebrow color={colors.brand600}>Faces, not a form</Eyebrow>
        <Display size={24} style={{ marginTop: 6 }}>
          The people who read your card.
        </Display>
        <Text style={st.facts}>{`${COMPANY.legalName}, Mumbai. CIN ${COMPANY.cin} · GSTIN ${COMPANY.gstin}. Every payment gets a GST invoice.`}</Text>
      </View>
      {COMPANY.directors.map((d) => (
        <View key={d} style={st.person}>
          <View style={st.initials}>
            <Text style={st.initialsText}>{d.split(' ').filter(Boolean).map((w, i, a) => (i === 0 || i === a.length - 1 ? w[0] : '')).join('')}</Text>
          </View>
          <View>
            <Text style={st.personName}>{d}</Text>
            <Text style={st.personRole}>Director</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

/** Closing call: "Your card takes one minute…" with the sign-up (or dashboard) button, and a call button. */
export function FinalCall({ authed }: { authed: boolean }) {
  const router = useRouter();
  return (
    <View style={st.final}>
      <Display size={30} style={{ lineHeight: 30 }}>
        Your card takes one minute. Your degree takes four years. Start now.
      </Display>
      <Pressable onPress={() => (authed ? router.navigate('/me') : router.push('/login'))} style={st.finalBtn} accessibilityRole="button">
        <Text style={st.finalBtnText}>{authed ? 'Go to my dashboard' : 'Build my athlete card'}</Text>
        <Ionicons name="arrow-forward" size={18} color={colors.chalk} />
      </Pressable>
      <Pressable onPress={callSupport} style={st.callBtn} accessibilityRole="button" accessibilityLabel={`Call the office on ${COMPANY.phone}`}>
        <Ionicons name="call" size={18} color={colors.ink} />
        <Text style={st.callText}>{`Call ${COMPANY.phone}`}</Text>
      </Pressable>
    </View>
  );
}

const GOLD = colors.gold;
const st = StyleSheet.create({
  band: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.chalk, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 8, borderWidth: 1, borderColor: colors.line },
  bandLogo: { width: 26, height: 26, borderRadius: 13 },
  bandText: { flex: 1, fontSize: 13, fontFamily: fonts.bold, color: colors.ink },
  heroWrap: { backgroundColor: colors.brand700, borderRadius: 24, padding: space.lg },
  heroFlat: { backgroundColor: 'transparent', borderRadius: 0, padding: 0 },
  heroLead: { marginTop: space.sm, fontSize: 14.5, lineHeight: 21, color: 'rgba(255,253,248,0.88)' },
  hindi: { marginTop: 4, fontSize: 13.5, fontFamily: fonts.medium, color: 'rgba(255,253,248,0.88)' },
  cardFrame: { marginTop: space.lg, borderRadius: 20, padding: 3, backgroundColor: 'rgba(255,253,248,0.35)' },
  card: { borderRadius: 17, backgroundColor: colors.chalk, padding: space.md, overflow: 'hidden' },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sportPanel: { marginTop: 10, flexDirection: 'row', alignItems: 'flex-end', gap: 8, height: 60, borderRadius: 12, backgroundColor: colors.brand600, paddingHorizontal: 12, paddingVertical: 8 },
  panelSide: { fontSize: 12, fontFamily: fonts.bold, color: 'rgba(255,253,248,0.9)', textAlign: 'right', lineHeight: 16 },
  chipLabel: { fontSize: 10.5, fontFamily: fonts.bold, letterSpacing: 1, textTransform: 'uppercase', color: colors.slate500, marginBottom: 6 },
  chip: { minHeight: 36, paddingHorizontal: 12, borderRadius: 18, borderWidth: 1, borderColor: 'rgba(18,17,16,0.18)', backgroundColor: '#ffffff', justifyContent: 'center' },
  chipOn: { backgroundColor: colors.brand600, borderColor: colors.brand600 },
  chipText: { fontSize: 13, fontFamily: fonts.semibold, color: colors.ink },
  readyRow: { marginTop: space.md, flexDirection: 'row', justifyContent: 'space-between' },
  ready: { fontSize: 11.5, fontFamily: fonts.semibold, color: colors.ink },
  track: { marginTop: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(18,17,16,0.08)', overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 3, backgroundColor: colors.brand600 },
  phoneLabel: { marginTop: space.md, fontSize: 13, fontFamily: fonts.semibold, color: colors.ink },
  phoneRow: { marginTop: 8, flexDirection: 'row', gap: 8 },
  cc: { borderRadius: 10, borderWidth: 1, borderColor: 'rgba(18,17,16,0.18)', backgroundColor: colors.paper, paddingHorizontal: 10, justifyContent: 'center' },
  ccText: { fontSize: 14, fontFamily: fonts.semibold, color: colors.ink },
  phoneInput: { flex: 1, height: 46, borderRadius: 10, borderWidth: 1, borderColor: 'rgba(18,17,16,0.18)', backgroundColor: '#ffffff', paddingHorizontal: 12, fontSize: 16, fontFamily: fonts.medium, color: colors.ink },
  error: { marginTop: 6, fontSize: 12, fontFamily: fonts.semibold, color: colors.brand700 },
  send: { marginTop: 10, minHeight: 48, borderRadius: 12, backgroundColor: colors.brand600, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  sendText: { fontSize: 15.5, fontFamily: fonts.bold, color: '#ffffff' },
  small: { marginTop: 6, fontSize: 11.5, lineHeight: 16, color: colors.slate500 },
  notReady: { marginTop: space.md, textAlign: 'center', fontSize: 14, color: 'rgba(255,253,248,0.85)' },
  notReadyLink: { fontFamily: fonts.bold, color: colors.chalk, textDecorationLine: 'underline', textDecorationColor: colors.chalk },
  explore: { fontSize: 14.5, fontFamily: fonts.bold, color: 'rgba(255,253,248,0.85)' },
  fedCard: { backgroundColor: colors.ink, borderRadius: 20, padding: space.lg, gap: space.sm },
  fedRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: colors.chalk, borderRadius: 16, padding: space.md },
  fedLogo: { width: 64, height: 64, borderRadius: 32 },
  fedName: { flex: 1, fontSize: 18, fontFamily: fonts.extrabold, color: colors.ink, lineHeight: 22 },
  facts: { marginTop: space.sm, fontSize: 14.5, lineHeight: 21, color: colors.slate600 },
  person: { flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: colors.chalk, borderRadius: 18, padding: space.md, borderWidth: 1, borderColor: colors.line },
  initials: { width: 64, height: 64, borderRadius: 16, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  initialsText: { fontSize: 22, fontFamily: fonts.black, color: GOLD },
  personName: { fontSize: 17, fontFamily: fonts.extrabold, color: colors.ink },
  personRole: { fontSize: 14, color: colors.slate500 },
  final: { backgroundColor: GOLD, borderRadius: 24, padding: space.lg, gap: space.md },
  finalBtn: { minHeight: 54, borderRadius: 16, backgroundColor: colors.ink, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  finalBtnText: { fontSize: 16.5, fontFamily: fonts.extrabold, color: colors.chalk },
  callBtn: { minHeight: 48, borderRadius: 16, borderWidth: 1.5, borderColor: colors.ink, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  callText: { fontSize: 15, fontFamily: fonts.bold, color: colors.ink },
});
