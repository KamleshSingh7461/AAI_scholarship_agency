import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { Stack, useRouter } from 'expo-router';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ATHLETE_SPORT_OPTIONS, HOME_COUNTRY, toE164 } from '@aci/contracts';
import { useAuth } from '@/auth/auth-context';
import { shortSport, sportIcon } from '@/home/sports';
import { CampusBackdrop, HERO_RED } from '@/home/web-sections';
import { matchPrograms, saveQuiz, type QuizAnswers } from '@/lib/quiz';
import type { CatalogProgram, Page } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { Display, Eyebrow, Text, TextInput } from '@/ui/text';
import { CountryCode, phonePlaceholder, phoneProblem } from '@/ui/country-code';
import { colors, fonts, radius, space } from '@/ui/theme';
import { haptic } from '@/ui/toast';

type Step = 'who' | 'sport' | 'age' | 'checking' | 'result';
const WHO: { who: QuizAnswers['who']; gender: QuizAnswers['gender']; label: string; sub: string }[] = [
  { who: 'self', gender: 'MALE', label: 'Me', sub: 'I am a boy' },
  { who: 'self', gender: 'FEMALE', label: 'Me', sub: 'I am a girl' },
  { who: 'son', gender: 'MALE', label: 'My son', sub: 'I am a parent' },
  { who: 'daughter', gender: 'FEMALE', label: 'My daughter', sub: 'I am a parent' },
];
const AGES = Array.from({ length: 12 }, (_, i) => i + 14); // 14–25, then "26 or older"
/** Shown first: the sports most Indian school and college athletes play (same list as the website's quiz). */
const POPULAR = ['Cricket', 'Football', 'Athletics', 'Kabaddi', 'Badminton', 'Hockey', 'Volleyball', 'Basketball', 'Wrestling', 'Boxing', 'Table Tennis', 'Chess'];
const LABELS = ['Who', 'Sport', 'Age', 'Result'];
const TAP_DELAY = 180;

/**
 * "Find my scholarships": three one-tap questions (who, sport, age), a short check, then the matches with the
 * university names held back until the athlete registers, and the mobile number on the same card. Same funnel as the
 * website's /start. The answers pre-fill the profile after sign-up.
 */
export default function StartQuiz() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { status } = useAuth();
  const programs = useApi<Page<CatalogProgram>>('/catalog/programs', { pageSize: 100 });
  const [step, setStep] = useState<Step>('who');
  const [who, setWho] = useState<(typeof WHO)[number] | null>(null);
  const [sport, setSport] = useState('');
  const [age, setAge] = useState<number | null>(null);
  const [allSports, setAllSports] = useState(false);
  const [country, setCountry] = useState(HOME_COUNTRY);
  const [phone, setPhone] = useState('');
  const [phoneError, setPhoneError] = useState<string | null>(null);

  const sports = ATHLETE_SPORT_OPTIONS as readonly string[];
  const popular = POPULAR.filter((s) => sports.includes(s));
  const shown = allSports ? [...popular, ...sports.filter((s) => !popular.includes(s))] : popular;
  const list = programs.data?.items ?? [];
  const matches = useMemo(() => (who && sport && age ? matchPrograms(list, sport, age, who.gender) : []), [list, who, sport, age]);
  const unis = [...new Map(matches.map((p) => [p.university.id, p])).values()];
  const partners = new Set(list.map((p) => p.university.id)).size;
  const best = matches.reduce((m, p) => Math.max(m, Math.round(p.tuitionCoverageBps / 100)), 0);
  const subject = who?.who === 'son' ? 'your son' : who?.who === 'daughter' ? 'your daughter' : 'you';
  const ageLabel = age === 26 ? '26+' : String(age ?? '');

  useEffect(() => {
    if (step !== 'checking') return;
    const t = setTimeout(() => setStep('result'), 1600);
    return () => clearTimeout(t);
  }, [step]);
  useEffect(() => {
    if (step === 'result' && who && sport && age) void saveQuiz({ who: who.who, gender: who.gender, sport, age, matches: matches.length });
  }, [step, who, sport, age, matches.length]);

  const next = (to: Step) => setTimeout(() => setStep(to), TAP_DELAY);
  const at = step === 'who' ? 0 : step === 'sport' ? 1 : step === 'age' ? 2 : 3;

  const submit = () => {
    const e164 = toE164(country, phone);
    if (!e164) {
      setPhoneError(phoneProblem(country));
      haptic('error');
      return;
    }
    haptic('select');
    router.push({ pathname: '/login', params: { phone: e164, from: 'start' } });
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: HERO_RED }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen options={{ headerShown: false }} />
      <CampusBackdrop height={insets.top + 600} />
      <ScrollView contentContainerStyle={[st.wrap, { paddingTop: insets.top + space.md, paddingBottom: insets.bottom + space.xl }]} keyboardShouldPersistTaps="handled">
        <View style={st.topRow}>
          <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close">
            <Ionicons name="close" size={26} color={colors.chalk} />
          </Pressable>
          <Eyebrow color="rgba(255,253,248,0.7)">Find my scholarships</Eyebrow>
          <View style={{ width: 26 }} />
        </View>

        <View style={st.progress} accessibilityLabel={`Step ${at + 1} of 4`}>
          {LABELS.map((l, i) => (
            <View key={l} style={{ flex: 1 }}>
              <View style={[st.progressBar, i <= at && st.progressOn]} />
              <Text style={[st.progressText, i === at && { color: colors.chalk }]}>{`${i + 1}. ${l}`}</Text>
            </View>
          ))}
        </View>

        <Animated.View key={step} entering={FadeInDown.duration(260)} style={st.card}>
          {step === 'who' && (
            <Question title="Who is the scholarship for?" hint="Tap one.">
              <View style={st.grid2}>
                {WHO.map((w) => (
                  <Pick key={w.label + w.sub} on={who === w} style={st.whoBox} onPress={() => (setWho(w), next('sport'))}>
                    <MaterialCommunityIcons name={w.who === 'self' ? 'run-fast' : 'account-group'} size={28} color={colors.brand600} />
                    <View>
                      <Text style={st.whoLabel}>{w.label}</Text>
                      <Text style={st.whoSub}>{w.sub}</Text>
                    </View>
                  </Pick>
                ))}
              </View>
            </Question>
          )}

          {step === 'sport' && (
            <Question back={() => setStep('who')} title={who?.who === 'self' ? 'Which sport do you play?' : `Which sport does ${subject} play?`} hint="Pick the main one.">
              <View style={st.grid3}>
                {shown.map((s) => (
                  <Pick key={s} on={sport === s} style={st.sportBox} onPress={() => (setSport(s), next('age'))}>
                    <MaterialCommunityIcons name={sportIcon(s)} size={26} color={colors.ink} />
                    <Text style={st.sportText} numberOfLines={2}>
                      {shortSport(s)}
                    </Text>
                  </Pick>
                ))}
              </View>
              {!allSports && sports.length > shown.length ? (
                <Pressable onPress={() => setAllSports(true)} style={st.more} accessibilityRole="button">
                  <Text style={st.moreText}>{`Show all sports (+${sports.length - shown.length})`}</Text>
                </Pressable>
              ) : null}
            </Question>
          )}

          {step === 'age' && (
            <Question back={() => setStep('sport')} title={who?.who === 'self' ? 'How old are you?' : `How old is ${subject}?`} hint="Age today.">
              <View style={st.grid4}>
                {AGES.map((n) => (
                  <Pick key={n} on={age === n} style={st.ageBox} onPress={() => (setAge(n), next('checking'))}>
                    <Text style={st.ageText}>{n}</Text>
                  </Pick>
                ))}
              </View>
              <Pick on={age === 26} style={[st.ageBox, { marginTop: 10, width: '100%' }]} onPress={() => (setAge(26), next('checking'))}>
                <Text style={st.whoLabel}>26 or older</Text>
              </Pick>
            </Question>
          )}

          {step === 'checking' && (
            <View accessibilityLiveRegion="polite">
              <Display size={28}>{partners ? `Checking ${partners} universit${partners === 1 ? 'y' : 'ies'}…` : 'Checking open scholarships…'}</Display>
              <View style={{ marginTop: space.lg, gap: space.md }}>
                {[`Sport: ${shortSport(sport)}`, `Age: ${ageLabel}`, 'Open seats and closing dates'].map((t, i) => (
                  <Animated.View key={t} entering={FadeIn.delay(i * 400).duration(300)} style={st.checkRow}>
                    <MaterialCommunityIcons name="check-decagram" size={22} color={colors.accent600} />
                    <Text style={st.checkText}>{t}</Text>
                  </Animated.View>
                ))}
              </View>
            </View>
          )}

          {step === 'result' && (
            <View accessibilityLiveRegion="polite">
              <View style={[st.badge, { backgroundColor: matches.length ? colors.accent50 : '#f8ecd4' }]}>
                <MaterialCommunityIcons name={matches.length ? 'check-decagram' : 'clock-outline'} size={26} color={matches.length ? colors.accent600 : '#7a4b00'} />
              </View>
              <Display size={26} style={{ marginTop: space.md }}>
                {matches.length
                  ? `Good news: ${matches.length} scholarship${matches.length === 1 ? '' : 's'} match${matches.length === 1 ? 'es' : ''} ${subject}`
                  : `${shortSport(sport)} scholarships for age ${ageLabel} are not open yet`}
              </Display>
              <Text style={st.resultSub}>
                {matches.length
                  ? `${shortSport(sport)} · age ${ageLabel}${best ? ` · up to ${best}% of tuition covered` : ''}`
                  : `New scholarships are added through the year. Register free now and your answers are saved, so ${subject} can apply the day one opens.`}
              </Text>

              {unis.slice(0, 4).map((p) => (
                <View key={p.university.id} style={st.uniRow}>
                  <Ionicons name="school" size={18} color={colors.slate400} />
                  {/* University names stay hidden until the athlete registers. */}
                  <View style={st.blur} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                    <View style={[st.blurBar, { width: `${50 + ((p.university.name.length * 7) % 40)}%` }]} />
                  </View>
                  <Text style={st.register}>Register to see</Text>
                </View>
              ))}

              {status === 'authenticated' ? (
                <Pressable onPress={() => router.replace('/scholarships')} style={st.primary} accessibilityRole="button">
                  <Text style={st.primaryText}>Go to my scholarships</Text>
                  <Ionicons name="arrow-forward" size={18} color={colors.chalk} />
                </Pressable>
              ) : (
                <View style={st.phoneBlock}>
                  <Text style={st.phoneTitle}>{matches.length ? 'Where should we send your matches?' : 'Register free to be ready'}</Text>
                  <Text style={st.phoneHint}>Your mobile number. Next, you type the 6-digit code we send you on WhatsApp. No password.</Text>
                  <View style={[st.phoneBox, !!phoneError && { borderColor: colors.brand600, borderWidth: 2 }]}>
                    <CountryCode iso={country} onChange={(iso) => (setCountry(iso), setPhoneError(null))} />
                    <TextInput
                      style={st.phoneInput}
                      value={phone}
                      onChangeText={(v) => (setPhone(v.replace(/[^\d+ ()-]/g, '').slice(0, 20)), setPhoneError(null))}
                      placeholder={phonePlaceholder(country)}
                      placeholderTextColor={colors.slate400}
                      keyboardType="phone-pad"
                      autoComplete="tel"
                      textContentType="telephoneNumber"
                      returnKeyType="send"
                      onSubmitEditing={submit}
                      accessibilityLabel="Mobile number"
                    />
                  </View>
                  {phoneError ? <Text style={st.error}>{phoneError}</Text> : null}
                  <Pressable onPress={submit} style={({ pressed }) => [st.primary, pressed && { opacity: 0.9 }]} accessibilityRole="button">
                    <Text style={st.primaryText}>{matches.length ? 'Show my matches' : 'Register free'}</Text>
                    <Ionicons name="arrow-forward" size={18} color={colors.chalk} />
                  </Pressable>
                  <View style={st.safe}>
                    <Ionicons name="shield-checkmark-outline" size={16} color={colors.accent700} />
                    <Text style={st.safeText}>Free to register and apply. We use your number only for your account.</Text>
                  </View>
                </View>
              )}

              <View style={st.footer}>
                <Pressable onPress={() => (setWho(null), setSport(''), setAge(null), setStep('who'))} hitSlop={10}>
                  <Text style={st.footLink}>← Start again</Text>
                </Pressable>
                {status !== 'authenticated' ? (
                  <Pressable onPress={() => router.push('/login')} hitSlop={10}>
                    <Text style={st.footLink}>Already registered? Log in</Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          )}
        </Animated.View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Question({ title, hint, back, children }: { title: string; hint: string; back?: () => void; children: ReactNode }) {
  return (
    <View>
      {back ? (
        <Pressable onPress={back} hitSlop={10} style={{ marginBottom: space.sm, alignSelf: 'flex-start' }} accessibilityRole="button">
          <Text style={st.footLink}>← Back</Text>
        </Pressable>
      ) : null}
      <Display size={28}>{title}</Display>
      <Text style={st.hint}>{hint}</Text>
      <View style={{ marginTop: space.lg }}>{children}</View>
    </View>
  );
}

function Pick({ on, onPress, style, children }: { on: boolean; onPress: () => void; style?: object; children: ReactNode }) {
  return (
    <Pressable
      onPress={() => (haptic('select'), onPress())}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      style={({ pressed }) => [st.pick, style, on && st.pickOn, pressed && { transform: [{ scale: 0.97 }] }]}
    >
      {children}
    </Pressable>
  );
}

const st = StyleSheet.create({
  wrap: { paddingHorizontal: space.lg, gap: space.lg, flexGrow: 1 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  progress: { flexDirection: 'row', gap: 8 },
  progressBar: { height: 6, borderRadius: 3, backgroundColor: 'rgba(255,253,248,0.25)' },
  progressOn: { backgroundColor: colors.chalk },
  progressText: { marginTop: 6, fontSize: 12, fontFamily: fonts.bold, color: 'rgba(255,253,248,0.7)' },
  card: { backgroundColor: colors.chalk, borderRadius: 24, padding: space.lg },
  hint: { marginTop: 4, fontSize: 15, color: colors.slate500 },
  grid2: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  grid3: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  grid4: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pick: { borderRadius: 16, backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.line },
  pickOn: { backgroundColor: colors.brand50, borderWidth: 2, borderColor: colors.brand600 },
  whoBox: { width: '48%', flexGrow: 1, minHeight: 116, padding: space.md, justifyContent: 'space-between' },
  whoLabel: { fontSize: 18, fontFamily: fonts.extrabold, color: colors.ink },
  whoSub: { fontSize: 13.5, color: colors.slate500, marginTop: 2 },
  sportBox: { width: '31%', flexGrow: 1, minHeight: 86, alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 4, paddingVertical: 10 },
  sportText: { fontSize: 12.5, fontFamily: fonts.bold, color: colors.ink, textAlign: 'center' },
  more: { marginTop: space.md, height: 48, borderRadius: 16, borderWidth: 2, borderStyle: 'dashed', borderColor: colors.lineStrong, alignItems: 'center', justifyContent: 'center' },
  moreText: { fontSize: 15, fontFamily: fonts.bold, color: colors.slate600 },
  ageBox: { width: '23%', flexGrow: 1, height: 56, alignItems: 'center', justifyContent: 'center' },
  ageText: { fontSize: 20, fontFamily: fonts.extrabold, color: colors.ink },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  checkText: { fontSize: 16, fontFamily: fonts.semibold, color: colors.ink },
  badge: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  resultSub: { marginTop: 6, fontSize: 15, lineHeight: 21, color: colors.slate600 },
  uniRow: { marginTop: space.sm, flexDirection: 'row', alignItems: 'center', gap: space.sm, backgroundColor: colors.paper, borderRadius: 12, paddingHorizontal: space.md, paddingVertical: 12 },
  blur: { flex: 1 },
  blurBar: { height: 12, borderRadius: 6, backgroundColor: colors.slate200 },
  register: { fontSize: 10.5, fontFamily: fonts.bold, letterSpacing: 0.8, textTransform: 'uppercase', color: colors.brand600 },
  phoneBlock: { marginTop: space.lg, paddingTop: space.lg, borderTopWidth: 1, borderTopColor: colors.line, gap: space.sm },
  phoneTitle: { fontSize: 18, fontFamily: fonts.extrabold, color: colors.ink },
  phoneHint: { fontSize: 13.5, color: colors.slate500, lineHeight: 19 },
  phoneBox: { marginTop: 4, flexDirection: 'row', alignItems: 'center', gap: space.sm, height: 56, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.paper, paddingHorizontal: space.md },
  phoneInput: { flex: 1, fontSize: 19, fontFamily: fonts.bold, color: colors.ink, letterSpacing: 0.5, height: '100%' },
  error: { fontSize: 13.5, fontFamily: fonts.semibold, color: colors.brand600 },
  primary: { marginTop: space.sm, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm, minHeight: 56, borderRadius: 14, backgroundColor: colors.brand600 },
  primaryText: { fontSize: 17, fontFamily: fonts.extrabold, color: colors.chalk },
  safe: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  safeText: { flex: 1, fontSize: 12, color: colors.slate500 },
  footer: { marginTop: space.lg, flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: space.sm },
  footLink: { fontSize: 14, fontFamily: fonts.semibold, color: colors.slate500 },
});
