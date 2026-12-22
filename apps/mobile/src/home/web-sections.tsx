import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import Animated, { FadeInRight, ZoomIn } from 'react-native-reanimated';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { COMPANY } from '@/lib/company';
import { callSupport, whatsappSupport } from '@/lib/links';
import { Display, Eyebrow, Text, TextInput } from '@/ui/text';
import { CountryCode, phonePlaceholder, phoneProblem } from '@/ui/country-code';
import { HOME_COUNTRY, toE164 } from '@aci/contracts';
import { colors, fonts, radius, space } from '@/ui/theme';
import { haptic } from '@/ui/toast';
import { sportIcon } from './sports';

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
const LEVELS = [
  { v: 'District', d: 'Played for my district' },
  { v: 'State', d: 'Represented my state' },
  { v: 'National', d: 'Nationals or a national camp' },
  { v: 'International', d: 'Played for India' },
];
const AGES = ['15', '16', '17', '18', '19', '20', '21', '22+'];
const QUESTIONS = ['What do you play?', 'Your best level?', 'How old are you?', 'Where do universities reach you?'];
export const INTAKE = '2027–28';
const ACI_MARK = require('../../assets/icon.png');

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
 * The website's "draft card" hero (apps/web-public/components/home/draft-card.tsx): a broadcast "LIVE" strap, the
 * headline, a premium athlete pass that fills in as the visitor answers, and one question at a time below it (sport,
 * level, age, mobile number). Each answer pops onto the card; the level lands as a stamp.
 */
export function AthleteCardHero({
  authed,
  onExplore,
  heading = true,
  flat = false,
}: {
  authed: boolean;
  onExplore?: () => void;
  heading?: boolean;
  flat?: boolean;
}) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [sport, setSport] = useState('');
  const [level, setLevel] = useState('');
  const [age, setAge] = useState('');
  const [country, setCountry] = useState(HOME_COUNTRY);
  const [phone, setPhone] = useState('');
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);
  const e164 = toE164(country, phone);
  const done = [sport, level, age, e164 ? 'x' : ''].filter(Boolean).length;

  // Pick, let the card print it, then move to the next question.
  const pick = (set: (v: string) => void, v: string) => {
    set(v);
    haptic('select');
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setStep((n) => Math.min(n + 1, 3)), 320);
  };

  const submit = () => {
    if (!e164) {
      setError(phoneProblem(country));
      haptic('error');
      return;
    }
    setError(null);
    haptic('select');
    router.push({ pathname: '/login', params: { phone: e164, from: 'home draft card' } });
  };

  return (
    <View style={[st.heroWrap, flat && st.heroFlat]}>
      {heading ? (
        <>
          <Strap tag="Live" text={`${INTAKE} intake · registering now`} />
          <Display size={34} color={colors.chalk} style={{ marginTop: 12, lineHeight: 36 }}>
            Universities pick from the cards. <Text style={dc.highlight}>Build yours in 4 taps.</Text>
          </Display>
        </>
      ) : null}
      <Text style={[st.hindi, { marginTop: heading ? 8 : 0 }]}>अपना कार्ड बनाइए, यूनिवर्सिटी चुनेंगी।</Text>

      <PassCard sport={sport} level={level} age={age} done={done} />

      <View style={dc.panel}>
        <View style={dc.panelTop}>
          <View style={dc.dots}>
            {[0, 1, 2, 3].map((n) => (
              <View key={n} style={[dc.dot, n < step && dc.dotDone, n === step && dc.dotOn]} />
            ))}
          </View>
          {step > 0 ? (
            <Pressable onPress={() => setStep((n) => n - 1)} hitSlop={12} accessibilityRole="button" accessibilityLabel="Back to the previous question">
              <Text style={dc.back}>← Back</Text>
            </Pressable>
          ) : (
            <Text style={dc.taps}>4 taps · free</Text>
          )}
        </View>
        <Eyebrow color={colors.brand700} style={{ marginTop: 12 }}>{`Step ${step + 1} of 4`}</Eyebrow>
        <Display size={26} color={colors.ink} style={{ marginTop: 2 }} accessibilityLiveRegion="polite">
          {QUESTIONS[step]}
        </Display>

        <Animated.View key={step} entering={FadeInRight.duration(260)} style={{ marginTop: 14 }}>
          {step === 0 ? (
            <Grid
              cols={4}
              items={SPORTS}
              render={(s) => (
                <Tile on={sport === s} onPress={() => pick(setSport, s)} label={s} style={dc.sportTile}>
                  <MaterialCommunityIcons name={sportIcon(s)} size={26} color={sport === s ? '#ffffff' : colors.ink} />
                  <Text numberOfLines={1} style={[dc.sportName, sport === s && { color: '#ffffff' }]}>
                    {s}
                  </Text>
                </Tile>
              )}
            />
          ) : step === 1 ? (
            <Grid
              cols={2}
              items={LEVELS.map((l) => l.v)}
              render={(v) => {
                const l = LEVELS.find((x) => x.v === v)!;
                const on = level === v;
                return (
                  <Tile on={on} onPress={() => pick(setLevel, v)} label={`${v}: ${l.d}`} style={dc.levelTile}>
                    <Display size={19} color={on ? '#ffffff' : colors.ink}>
                      {v}
                    </Display>
                    <Text style={[dc.levelSub, on && { color: 'rgba(255,255,255,0.85)' }]}>{l.d}</Text>
                  </Tile>
                );
              }}
            />
          ) : step === 2 ? (
            <Grid
              cols={4}
              items={AGES}
              render={(a) => (
                <Tile on={age === a} onPress={() => pick(setAge, a)} label={`Age ${a}`} style={dc.ageTile}>
                  <Text style={[dc.ageText, age === a && { color: '#ffffff' }]}>{a}</Text>
                </Tile>
              )}
            />
          ) : authed ? (
            <Pressable onPress={() => router.navigate('/me')} style={st.send} accessibilityRole="button">
              <Text style={st.sendText}>Go to my dashboard</Text>
              <Ionicons name="arrow-forward" size={18} color="#ffffff" />
            </Pressable>
          ) : (
            <>
              <View style={[st.phoneRow, { marginTop: 0 }]}>
                <CountryCode iso={country} onChange={(iso) => (setCountry(iso), setError(null))} style={st.cc} />
                <TextInput
                  style={[st.phoneInput, !!error && { borderColor: colors.brand600 }]}
                  value={phone}
                  onChangeText={(v) => (setPhone(v.replace(/[^\d+ ()-]/g, '').slice(0, 20)), setError(null))}
                  placeholder={phonePlaceholder(country)}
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
                <Ionicons name="arrow-forward" size={18} color="#ffffff" />
              </Pressable>
              <Text style={st.small}>We send a 6-digit code on WhatsApp. No password, no fee to apply.</Text>
            </>
          )}
        </Animated.View>

        {!authed ? (
          <Text style={dc.notReady}>
            Not ready?{' '}
            <Text style={dc.notReadyLink} onPress={() => router.push('/start')} accessibilityRole="link">
              See your matches in 30 seconds
            </Text>
          </Text>
        ) : null}
      </View>

      {onExplore ? (
        <Pressable onPress={onExplore} hitSlop={10} style={{ alignSelf: 'center', marginTop: space.md }} accessibilityRole="button">
          <Text style={st.explore}>Explore scholarships first</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** Sports-broadcast strap: a red "LIVE" block with a dot, then a white block, both slanted, and a gold sliver. */
function Strap({ tag, text }: { tag: string; text: string }) {
  return (
    <View style={dc.strap}>
      <View style={[dc.strapBlock, { backgroundColor: colors.brand600 }]}>
        <View style={dc.unskew}>
          <View style={dc.strapDot} />
          <Text style={[dc.strapText, { color: '#ffffff' }]}>{tag}</Text>
        </View>
      </View>
      <View style={[dc.strapBlock, { backgroundColor: colors.chalk, flexShrink: 1 }]}>
        <View style={dc.unskew}>
          <Text numberOfLines={1} style={[dc.strapText, { color: colors.ink }]}>
            {text}
          </Text>
        </View>
      </View>
      <View style={dc.strapGold} />
    </View>
  );
}

/** Rows of equal tiles; the last row is padded so tiles keep their width. */
function Grid({ cols, items, render }: { cols: number; items: string[]; render: (item: string) => ReactNode }) {
  const rows: string[][] = [];
  for (let n = 0; n < items.length; n += cols) rows.push(items.slice(n, n + cols));
  return (
    <View style={{ gap: 8 }}>
      {rows.map((row, r) => (
        <View key={r} style={{ flexDirection: 'row', gap: 8 }}>
          {row.map((item) => (
            <View key={item} style={{ flex: 1 }}>
              {render(item)}
            </View>
          ))}
          {Array.from({ length: cols - row.length }, (_, k) => (
            <View key={`pad${k}`} style={{ flex: 1 }} />
          ))}
        </View>
      ))}
    </View>
  );
}

function Tile({ on, onPress, label, style, children }: { on: boolean; onPress: () => void; label: string; style: object; children: ReactNode }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      accessibilityLabel={label}
      style={({ pressed }) => [dc.tile, style, on && dc.tileOn, pressed && { transform: [{ scale: 0.97 }] }]}
    >
      {children}
    </Pressable>
  );
}

const BARCODE = [1, 2, 1, 1, 3, 1, 2, 1, 1, 2, 1, 3, 1, 1, 2, 1, 2, 1, 1, 3, 1, 2, 1, 1];

/**
 * The athlete pass: a foil edge, deep-red jersey with stripes, stadium track lanes and a floodlight, a spot-lit sport
 * portrait, a gold scholarship medal, a dark stat strip and a scoreboard footer (serial, barcode, four lights).
 */
function PassCard({ sport, level, age, done }: { sport: string; level: string; age: string; done: number }) {
  const icon = sport ? sportIcon(sport) : 'trophy-outline';
  const serial = `ACI-2027-${String(1000 + done * 1137).slice(-4)}`;
  const stats: [string, string][] = [
    ['Level', level],
    ['Age', age],
    ['Intake', '27–28'],
  ];
  return (
    <View style={dc.cardWrap}>
      <LinearGradient colors={['#f4c65a', '#fff7df', '#d0262e', '#f4c65a', '#ffffff', '#ae1c23']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={dc.foil}>
        <LinearGradient colors={['#e1363e', '#ae1c23', '#6a0d13']} locations={[0, 0.45, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={dc.card}>
          {/* Jersey stripes, track lanes, floodlight. */}
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            {Array.from({ length: 16 }, (_, k) => (
              <View key={k} style={[dc.stripe, { left: k * 24 - 80 }]} />
            ))}
            {[0, 1, 2, 3, 4].map((k) => (
              <View
                key={`l${k}`}
                style={[dc.lane, { right: -150 + k * 14, top: -50 + k * 14, width: 300 - k * 28, height: 240 - k * 28, borderRadius: 120 - k * 14 }]}
              />
            ))}
            <LinearGradient
              colors={['rgba(255,255,255,0.22)', 'rgba(255,255,255,0)']}
              start={{ x: 0, y: 0 }}
              end={{ x: 0.55, y: 0.55 }}
              style={StyleSheet.absoluteFill}
            />
          </View>

          <View style={dc.cardHead}>
            <View style={dc.row}>
              <Image source={ACI_MARK} style={dc.mark} contentFit="cover" />
              <Text style={dc.cardLabel}>Athlete card</Text>
            </View>
            <View style={dc.row}>
              <Text style={[dc.cardLabel, { color: colors.gold, letterSpacing: 1.2 }]}>{INTAKE}</Text>
              <Image source={SGFI_LOGO} style={dc.seal} contentFit="cover" accessibilityLabel="Supported by SGFI" />
            </View>
          </View>

          <View style={dc.body}>
            <View style={dc.portrait}>
              <LinearGradient colors={['rgba(255,255,255,0.32)', 'rgba(255,255,255,0.05)']} style={StyleSheet.absoluteFill} />
              <View style={dc.portraitShadow} />
              <Animated.View key={icon} entering={ZoomIn.duration(280)}>
                <MaterialCommunityIcons name={icon} size={46} color="#ffffff" />
              </Animated.View>
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={dc.small}>Sport</Text>
              <Animated.View key={sport || 'none'} entering={ZoomIn.duration(280)}>
                <Display size={30} color={sport ? '#ffffff' : 'rgba(255,255,255,0.35)'} numberOfLines={1}>
                  {sport || 'Your sport'}
                </Display>
              </Animated.View>
              <View style={[dc.row, { marginTop: 6, gap: 8 }]}>
                <Medal />
                <Text style={dc.medalText}>
                  Sports scholarship{'\n'}
                  <Text style={{ fontFamily: fonts.extrabold, color: '#ffffff' }}>up to 100% fees</Text>
                </Text>
              </View>
            </View>
          </View>

          <View style={dc.stats}>
            {stats.map(([k, v], n) => (
              <View key={k} style={[dc.stat, n > 0 && dc.statLine]}>
                <Text style={dc.statKey}>{k}</Text>
                <Animated.View key={v || 'none'} entering={ZoomIn.duration(260)} style={dc.statVal}>
                  {!v ? (
                    <Text style={[dc.statNum, { color: 'rgba(255,255,255,0.3)' }]}>--</Text>
                  ) : k === 'Level' ? (
                    <View style={dc.stamp}>
                      <Text style={[dc.stampText, v.length > 8 && { fontSize: 9 }]}>{v}</Text>
                    </View>
                  ) : (
                    <Text style={dc.statNum}>{v}</Text>
                  )}
                </Animated.View>
              </View>
            ))}
          </View>

          <View style={dc.foot}>
            <View>
              <Text style={dc.serial}>{serial}</Text>
              <View style={dc.barcode}>
                {BARCODE.map((w, k) => (
                  <View key={k} style={{ width: w, height: 13, marginRight: k % 3 === 0 ? 3 : 2, backgroundColor: 'rgba(255,255,255,0.75)' }} />
                ))}
              </View>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={[dc.filled, done === 4 && { color: colors.gold }]}>{done === 4 ? 'Ready to send' : `${done} of 4 filled`}</Text>
              <View style={[dc.row, { gap: 4, marginTop: 5 }]}>
                {[0, 1, 2, 3].map((n) => (
                  <View key={n} style={[dc.light, n < done && dc.lightOn]} />
                ))}
              </View>
            </View>
          </View>
        </LinearGradient>
      </LinearGradient>
    </View>
  );
}

/** A gold medal on a red-and-white ribbon. */
function Medal() {
  return (
    <View style={dc.medal}>
      <View style={[dc.ribbon, { left: 11, backgroundColor: colors.chalk, transform: [{ rotate: '-14deg' }] }]} />
      <View style={[dc.ribbon, { right: 11, backgroundColor: colors.brand600, transform: [{ rotate: '14deg' }] }]} />
      <LinearGradient colors={['#fbe3a0', '#d9a53a', '#fff1c4', '#c48d22']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={dc.medalFace}>
        <View style={dc.medalInner}>
          <Text style={dc.medalNum}>100%</Text>
        </View>
      </LinearGradient>
    </View>
  );
}

/** Director photos, the same files the website uses (apps/web-public/public/team). */
const DIRECTOR_PHOTOS: Record<string, number> = {
  'Sunny Virendra Bhandarkar': require('../../assets/team/sunny-bhandarkar.jpg'),
  'Pranav Prakash Prabhu': require('../../assets/team/pranav-prabhu.jpg'),
};

export function WhoIsBehind({ universities }: { universities?: number }) {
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
        <Text style={st.fedText}>The national body that runs school sport competitions across India.</Text>
        {universities ? (
          <View style={st.fedUnis}>
            <Display size={30} color={colors.gold}>
              {String(universities)}
            </Display>
            <Text style={st.fedUnisText}>partner universities take athletes through us</Text>
          </View>
        ) : null}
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
          {DIRECTOR_PHOTOS[d] ? (
            <Image source={DIRECTOR_PHOTOS[d]} style={st.photo} contentFit="cover" accessibilityLabel={d} />
          ) : (
            <View style={st.initials}>
              <Text style={st.initialsText}>
                {d
                  .split(' ')
                  .filter(Boolean)
                  .map((w, i, a) => (i === 0 || i === a.length - 1 ? w[0] : ''))
                  .join('')}
              </Text>
            </View>
          )}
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
      <Pressable
        onPress={COMPANY.whatsapp ? whatsappSupport : callSupport}
        style={st.callBtn}
        accessibilityRole="button"
        accessibilityLabel={COMPANY.whatsapp ? `Chat with us on WhatsApp at ${COMPANY.whatsapp}` : `Call the office on ${COMPANY.phone}`}
      >
        <Ionicons name={COMPANY.whatsapp ? 'logo-whatsapp' : 'call'} size={18} color={colors.ink} />
        <Text style={st.callText}>{COMPANY.whatsapp ? `WhatsApp ${COMPANY.whatsapp}` : `Call ${COMPANY.phone}`}</Text>
      </Pressable>
    </View>
  );
}

const GOLD = colors.gold;
const st = StyleSheet.create({
  band: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.chalk,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: colors.line,
  },
  bandLogo: { width: 26, height: 26, borderRadius: 13 },
  bandText: { flex: 1, fontSize: 13, fontFamily: fonts.bold, color: colors.ink },
  heroWrap: { backgroundColor: colors.brand700, borderRadius: 24, padding: space.lg },
  heroFlat: { backgroundColor: 'transparent', borderRadius: 0, padding: 0 },
  hindi: { marginTop: 4, fontSize: 13.5, fontFamily: fonts.medium, color: 'rgba(255,253,248,0.88)' },
  phoneRow: { marginTop: 8, flexDirection: 'row', gap: 8 },
  cc: { borderRadius: 10, borderWidth: 1, borderColor: 'rgba(18,17,16,0.18)', backgroundColor: colors.paper, paddingHorizontal: 10, justifyContent: 'center' },
  phoneInput: { flex: 1, height: 46, borderRadius: 10, borderWidth: 1, borderColor: 'rgba(18,17,16,0.18)', backgroundColor: '#ffffff', paddingHorizontal: 12, fontSize: 16, fontFamily: fonts.medium, color: colors.ink },
  error: { marginTop: 6, fontSize: 12, fontFamily: fonts.semibold, color: colors.brand700 },
  send: {
    marginTop: 10,
    minHeight: 48,
    borderRadius: 12,
    backgroundColor: colors.brand600,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  sendText: { fontSize: 15.5, fontFamily: fonts.bold, color: '#ffffff' },
  small: { marginTop: 6, fontSize: 11.5, lineHeight: 16, color: colors.slate500 },
  explore: { fontSize: 14.5, fontFamily: fonts.bold, color: 'rgba(255,253,248,0.85)' },
  fedCard: { backgroundColor: colors.ink, borderRadius: 20, padding: space.lg, gap: space.sm },
  fedRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: colors.chalk, borderRadius: 16, padding: space.md },
  fedLogo: { width: 64, height: 64, borderRadius: 32 },
  fedText: { fontSize: 13.5, color: 'rgba(243,239,230,0.75)', lineHeight: 19, marginTop: 2 },
  fedUnis: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(243,239,230,0.2)',
    paddingTop: space.md,
    marginTop: space.xs,
  },
  fedUnisText: { flex: 1, fontSize: 14, fontFamily: fonts.bold, color: colors.chalk, lineHeight: 19 },
  fedName: { flex: 1, fontSize: 18, fontFamily: fonts.extrabold, color: colors.ink, lineHeight: 22 },
  facts: { marginTop: space.sm, fontSize: 14.5, lineHeight: 21, color: colors.slate600 },
  person: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    backgroundColor: colors.chalk,
    borderRadius: 18,
    padding: space.md,
    borderWidth: 1,
    borderColor: colors.line,
  },
  photo: { width: 64, height: 64, borderRadius: 16, backgroundColor: colors.paper2 },
  initials: { width: 64, height: 64, borderRadius: 16, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  initialsText: { fontSize: 22, fontFamily: fonts.black, color: GOLD },
  personName: { fontSize: 17, fontFamily: fonts.extrabold, color: colors.ink },
  personRole: { fontSize: 14, color: colors.slate500 },
  final: { backgroundColor: GOLD, borderRadius: 24, padding: space.lg, gap: space.md },
  finalBtn: { minHeight: 54, borderRadius: 16, backgroundColor: colors.ink, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  finalBtnText: { fontSize: 16.5, fontFamily: fonts.extrabold, color: colors.chalk },
  callBtn: {
    minHeight: 48,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: colors.ink,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  callText: { fontSize: 15, fontFamily: fonts.bold, color: colors.ink },
});

/** Draft-card hero and athlete pass. */
const dc = StyleSheet.create({
  highlight: { color: colors.gold, fontFamily: fonts.display, textDecorationLine: 'underline', textDecorationColor: colors.gold },
  strap: { flexDirection: 'row', alignItems: 'stretch', alignSelf: 'flex-start', maxWidth: '100%' },
  strapBlock: { transform: [{ skewX: '-12deg' }], paddingHorizontal: 9, paddingVertical: 5, justifyContent: 'center' },
  unskew: { transform: [{ skewX: '12deg' }], flexDirection: 'row', alignItems: 'center', gap: 6 },
  strapDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#ffffff' },
  strapText: { fontFamily: fonts.monoBold, fontSize: 10.5, letterSpacing: 1.4, textTransform: 'uppercase' },
  strapGold: { width: 6, marginLeft: 4, backgroundColor: colors.gold, transform: [{ skewX: '-12deg' }] },
  cardWrap: {
    marginTop: 18,
    marginHorizontal: 4,
    transform: [{ rotate: '-2deg' }],
    shadowColor: '#000',
    shadowOpacity: 0.45,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 18 },
    elevation: 14,
    borderRadius: 22,
  },
  foil: { borderRadius: 22, padding: 3 },
  card: { borderRadius: 19, overflow: 'hidden', paddingBottom: 12 },
  stripe: { position: 'absolute', top: -120, width: 2, height: 520, backgroundColor: 'rgba(255,255,255,0.06)', transform: [{ rotate: '25deg' }] },
  lane: { position: 'absolute', borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.12)' },
  cardHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 14, paddingTop: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  mark: { width: 20, height: 20, borderRadius: 6, borderWidth: 1, borderColor: 'rgba(255,255,255,0.4)' },
  cardLabel: { fontFamily: fonts.mono, fontSize: 9.5, letterSpacing: 2.2, textTransform: 'uppercase', color: 'rgba(255,253,248,0.9)' },
  seal: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: 'rgba(244,198,90,0.85)' },
  body: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingTop: 10, paddingBottom: 12 },
  portrait: {
    width: 84,
    height: 84,
    borderRadius: 16,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
  },
  portraitShadow: { position: 'absolute', bottom: 9, left: 16, right: 16, height: 6, borderRadius: 3, backgroundColor: 'rgba(0,0,0,0.25)' },
  small: { fontFamily: fonts.mono, fontSize: 9, letterSpacing: 1.6, textTransform: 'uppercase', color: 'rgba(255,253,248,0.65)' },
  medalText: { flex: 1, fontSize: 11, lineHeight: 14, fontFamily: fonts.semibold, color: 'rgba(255,253,248,0.85)' },
  medal: { width: 40, height: 46, alignItems: 'center' },
  ribbon: { position: 'absolute', bottom: 0, width: 8, height: 16 },
  medalFace: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'rgba(255,241,196,0.7)' },
  medalInner: { width: 30, height: 30, borderRadius: 15, borderWidth: 1, borderColor: 'rgba(168,116,26,0.5)', alignItems: 'center', justifyContent: 'center' },
  medalNum: { fontFamily: fonts.monoBold, fontSize: 8.5, color: '#5c3a06' },
  stats: {
    flexDirection: 'row',
    marginHorizontal: 10,
    borderRadius: 12,
    backgroundColor: 'rgba(0,0,0,0.3)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    paddingVertical: 8,
  },
  stat: { flex: 1, alignItems: 'center' },
  statLine: { borderLeftWidth: 1, borderLeftColor: 'rgba(255,255,255,0.1)' },
  statKey: { fontFamily: fonts.mono, fontSize: 8.5, letterSpacing: 1.4, textTransform: 'uppercase', color: 'rgba(255,253,248,0.55)' },
  statVal: { height: 26, justifyContent: 'center', marginTop: 2 },
  statNum: { fontFamily: fonts.monoBold, fontSize: 17, color: '#ffffff' },
  stamp: { borderWidth: 2, borderColor: colors.gold, borderRadius: 4, paddingHorizontal: 5, transform: [{ rotate: '-6deg' }] },
  stampText: { fontFamily: fonts.black, fontSize: 12, letterSpacing: 0.6, textTransform: 'uppercase', color: colors.gold },
  foot: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', paddingHorizontal: 14, paddingTop: 10 },
  serial: { fontFamily: fonts.monoBold, fontSize: 9.5, letterSpacing: 1, color: 'rgba(255,253,248,0.7)' },
  barcode: { flexDirection: 'row', marginTop: 4 },
  filled: { fontFamily: fonts.bold, fontSize: 9.5, letterSpacing: 1, textTransform: 'uppercase', color: 'rgba(255,253,248,0.7)' },
  light: { width: 20, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.2)' },
  lightOn: { backgroundColor: colors.gold, shadowColor: colors.gold, shadowOpacity: 0.9, shadowRadius: 5, shadowOffset: { width: 0, height: 0 } },
  panel: {
    marginTop: 10,
    borderRadius: 24,
    backgroundColor: colors.chalk,
    padding: 16,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
    elevation: 8,
  },
  panelTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  dots: { flexDirection: 'row', gap: 6 },
  dot: { width: 18, height: 5, borderRadius: 3, backgroundColor: 'rgba(18,17,16,0.12)' },
  dotDone: { backgroundColor: colors.brand600 },
  dotOn: { width: 34, backgroundColor: colors.brand600 },
  back: { fontSize: 14, fontFamily: fonts.bold, color: colors.slate600 },
  taps: { fontSize: 12.5, color: colors.slate500 },
  tile: { borderRadius: 16, borderWidth: 1, borderColor: 'rgba(18,17,16,0.1)', backgroundColor: '#ffffff' },
  tileOn: { backgroundColor: colors.brand600, borderColor: colors.brand600 },
  sportTile: { height: 72, alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 2 },
  sportName: { fontSize: 11.5, fontFamily: fonts.bold, color: colors.ink },
  levelTile: { minHeight: 78, padding: 12, justifyContent: 'center' },
  levelSub: { marginTop: 2, fontSize: 12, lineHeight: 16, color: colors.slate500 },
  ageTile: { height: 54, alignItems: 'center', justifyContent: 'center' },
  ageText: { fontSize: 22, fontFamily: fonts.black, color: colors.ink },
  notReady: { marginTop: 14, textAlign: 'center', fontSize: 13.5, color: colors.slate500 },
  notReadyLink: { fontFamily: fonts.bold, color: colors.brand700, textDecorationLine: 'underline' },
});
