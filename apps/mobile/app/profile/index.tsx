import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Stack, useRouter, type Href } from 'expo-router';
import { useEffect, useState, type ComponentProps } from 'react';
import { Alert, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { sportIcon, shortSport } from '@/home/sports';
import { api } from '@/lib/api';
import { useAthlete } from '@/lib/athlete-context';
import type { MeResponse } from '@/lib/types';
import { AccountSection } from '@/profile/account-section';
import { useMe } from '@/profile/use-me';
import { Avatar } from '@/ui/avatar';
import { Badge, Button, ErrorState, Loader, Notice } from '@/ui/components';
import { Display, Eyebrow, Text } from '@/ui/text';
import { colors, fonts, shadow, space } from '@/ui/theme';
import { useToast } from '@/ui/toast';

type IconName = ComponentProps<typeof Ionicons>['name'];

/** The 4-step athlete sign-up, one screen per step. Progress is saved after each step. */
export default function ProfileHub() {
  const router = useRouter();
  const me = useMe();
  const toast = useToast();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const shared = useAthlete();
  const photoId = me.data?.profile.profilePhotoDocumentId;
  // Keep the header avatars in step after the athlete changes their photo.
  useEffect(() => {
    if (me.data && shared.me && shared.me.profile.profilePhotoDocumentId !== photoId) void shared.refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photoId]);

  if (!me.data) return me.error ? <ErrorState message={me.error.message} onRetry={me.reload} /> : <Loader />;
  const { profile: p, completeness: c } = me.data;
  const hasRef1 = p.references.some((r) => r.position === 1);
  const steps: { n: string; title: string; sub: string; done: boolean; href: Href; icon: IconName }[] = [
    { n: '1', title: 'Personal info', sub: 'Name, date of birth, photo, address', done: c.steps.personal, href: '/profile/personal', icon: 'person-outline' },
    { n: '2', title: 'Academic info', sub: '10th, 12th and graduation', done: c.steps.academic, href: '/profile/academic', icon: 'school-outline' },
    { n: '3', title: 'Sports metrics', sub: 'Sport, physical metrics, medals', done: c.steps.sports, href: '/profile/sports', icon: 'medal-outline' },
    {
      n: '4a',
      title: 'Documents',
      sub: c.missingDocuments.length ? `${c.missingDocuments.length} required document${c.missingDocuments.length > 1 ? 's' : ''} missing` : 'ID, date of birth and address proof, photo',
      done: c.missingDocuments.length === 0,
      href: '/profile/documents',
      icon: 'document-text-outline',
    },
    { n: '4b', title: 'References', sub: 'A coach, trainer or teacher who knows you', done: hasRef1, href: '/profile/references', icon: 'people-outline' },
  ];
  const doneCount = steps.filter((s) => s.done).length;
  const name = [p.firstName, p.lastName].filter(Boolean).join(' ') || 'Your athlete profile';
  const sport = p.sports?.primarySport;

  const submit = () =>
    Alert.alert('Submit your profile?', 'Our team will review it. While it is being reviewed you cannot change it.', [
      { text: 'Not yet', style: 'cancel' },
      {
        text: 'Submit',
        onPress: async () => {
          setError(null);
          setSubmitting(true);
          try {
            await api<MeResponse>('/athletes/me/submit', { method: 'POST', body: {} });
            await me.refresh();
            toast('Profile submitted. You can now apply for scholarships.');
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setSubmitting(false);
          }
        },
      },
    ]);

  return (
    <ScrollView contentContainerStyle={st.wrap} refreshControl={<RefreshControl refreshing={me.refreshing} onRefresh={me.refresh} tintColor={colors.brand600} />}>
      <Stack.Screen options={{ title: 'Athlete profile' }} />

      {/* Identity card: photo (tap to change), name, athlete ID, sport, status and progress. */}
      <View style={st.hero}>
        <LinearGradient colors={[colors.ink, '#2a1416', colors.brand700]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
        <Pressable
          onPress={() => router.push('/profile/personal')}
          disabled={me.locked}
          accessibilityRole="button"
          accessibilityLabel={me.locked ? 'Profile photo' : 'Change profile photo'}
          style={st.avatarWrap}
        >
          <Avatar size={96} ring={colors.chalk} photoId={p.profilePhotoDocumentId} names={[p.firstName, p.lastName]} />
          {!me.locked ? (
            <View style={st.camera}>
              <Ionicons name="camera" size={14} color={colors.ink} />
            </View>
          ) : null}
        </Pressable>
        <Display size={30} color={colors.chalk} style={{ textAlign: 'center', marginTop: space.md }} numberOfLines={2}>
          {name}
        </Display>
        <View style={st.heroMeta}>
          {p.athleteCode ? <Eyebrow color={colors.onInkMuted}>{p.athleteCode}</Eyebrow> : null}
          {sport ? (
            <View style={st.sportPill}>
              <MaterialCommunityIcons name={sportIcon(sport)} size={13} color={colors.chalk} />
              <Text style={st.sportPillText}>{shortSport(sport)}</Text>
            </View>
          ) : null}
          <Badge status={p.status} />
        </View>
        <View style={st.progressWrap}>
          <View style={st.progressHead}>
            <Text style={st.progressLabel}>{me.locked ? 'Profile steps' : 'Profile progress'}</Text>
            <Text style={st.progressCount}>
              {doneCount}/{steps.length}
            </Text>
          </View>
          <View style={st.track}>
            <View style={[st.fill, { width: `${Math.round((doneCount / steps.length) * 100)}%` }]} />
          </View>
          {!me.locked ? <Text style={st.progressHint}>Saved after each step</Text> : null}
        </View>
      </View>

      {p.status === 'CHANGES_REQUESTED' ? (
        <Notice tone="amber" title="Our team asked for changes">
          {p.reviewRemarks ?? 'Please check your details and documents, then submit again.'}
        </Notice>
      ) : null}
      {p.status === 'SUBMITTED' ? <Notice tone="blue" title="Submitted for review">Our team is checking your profile. It is locked until they finish.</Notice> : null}
      {p.status === 'VERIFIED' ? <Notice tone="green" title="Your profile is verified">You can view everything here. Contact support if something needs to change.</Notice> : null}
      {p.status === 'REJECTED' ? <Notice tone="red" title="Your profile was not approved">{p.reviewRemarks ?? 'Contact support for details.'}</Notice> : null}

      <View>
        <Eyebrow color={colors.brand600}>Your details</Eyebrow>
        <Display size={26} style={{ marginTop: 4 }}>
          Profile steps
        </Display>
        <View style={st.rule} />
        <View style={{ gap: space.sm }}>
          {steps.map((s) => (
            <Pressable
              key={s.n}
              onPress={() => router.push(s.href)}
              style={({ pressed }) => [st.step, s.done && st.stepDone, pressed && { opacity: 0.85 }]}
              accessibilityRole="button"
              accessibilityLabel={`${s.title}, ${s.done ? 'done' : 'to do'}`}
            >
              <View style={[st.stepIcon, s.done && st.stepIconDone]}>
                <Ionicons name={s.icon} size={20} color={s.done ? colors.accent700 : colors.brand600} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={st.stepTitle}>{s.title}</Text>
                <Text style={st.stepSub}>{s.sub}</Text>
              </View>
              {s.done ? (
                <View style={st.doneTick}>
                  <Ionicons name="checkmark" size={14} color={colors.chalk} />
                </View>
              ) : (
                <View style={st.todo}>
                  <Text style={st.todoText}>Step {s.n}</Text>
                </View>
              )}
            </Pressable>
          ))}
        </View>
      </View>

      {!me.locked ? (
        <View style={{ gap: space.md }}>
          {c.missing.length ? (
            <View style={st.missing}>
              <Text style={st.missingTitle}>Still needed before you can submit</Text>
              {c.missing.map((m) => (
                <Text key={m} style={st.missingItem}>
                  • {m}
                </Text>
              ))}
            </View>
          ) : null}
          {error ? <Notice tone="red" title={error} /> : null}
          <Button title={p.status === 'CHANGES_REQUESTED' ? 'Submit again for review' : 'Submit profile for review'} onPress={submit} loading={submitting} disabled={!c.canSubmit} />
        </View>
      ) : null}

      <AccountSection p={p} />
    </ScrollView>
  );
}

const st = StyleSheet.create({
  wrap: { padding: space.lg, gap: space.xl, paddingBottom: space.xxl },
  hero: { borderRadius: 24, overflow: 'hidden', alignItems: 'center', paddingTop: space.xl, paddingHorizontal: space.lg, paddingBottom: space.lg },
  avatarWrap: { borderRadius: 999 },
  camera: { position: 'absolute', right: 0, bottom: 2, width: 30, height: 30, borderRadius: 15, backgroundColor: colors.gold, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.chalk },
  heroMeta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: space.sm, marginTop: space.sm },
  sportPill: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(255,253,248,0.16)', borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4 },
  sportPillText: { fontSize: 12, fontFamily: fonts.bold, color: colors.chalk },
  progressWrap: { alignSelf: 'stretch', marginTop: space.lg, backgroundColor: 'rgba(255,253,248,0.1)', borderRadius: 14, padding: space.md },
  progressHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  progressLabel: { fontSize: 13, fontFamily: fonts.bold, color: colors.chalk },
  progressCount: { fontSize: 13, fontFamily: fonts.extrabold, color: colors.gold },
  track: { height: 8, borderRadius: 4, backgroundColor: 'rgba(255,253,248,0.18)', marginTop: space.sm, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4, backgroundColor: colors.accent300 },
  progressHint: { fontSize: 11.5, color: colors.onInkMuted, marginTop: 6 },
  rule: { width: 32, height: 4, borderRadius: 2, backgroundColor: colors.brand600, marginTop: space.sm, marginBottom: space.lg },
  step: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, backgroundColor: colors.chalk, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line, ...shadow },
  stepDone: { backgroundColor: '#f6fbf7' },
  stepIcon: { width: 44, height: 44, borderRadius: 14, backgroundColor: colors.brand50, alignItems: 'center', justifyContent: 'center' },
  stepIconDone: { backgroundColor: colors.accent50 },
  stepTitle: { fontSize: 15.5, fontFamily: fonts.bold, color: colors.ink },
  stepSub: { fontSize: 12.5, color: colors.slate500, marginTop: 2, lineHeight: 17 },
  doneTick: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.accent600, alignItems: 'center', justifyContent: 'center' },
  todo: { borderRadius: 999, borderWidth: 1, borderColor: colors.brand600, paddingHorizontal: 8, paddingVertical: 3 },
  todoText: { fontSize: 11, fontFamily: fonts.bold, color: colors.brand600 },
  missing: { backgroundColor: colors.chalk, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line, padding: space.lg, gap: 4 },
  missingTitle: { fontSize: 14, fontFamily: fonts.bold, color: colors.ink, marginBottom: 4 },
  missingItem: { fontSize: 13, color: colors.slate600, lineHeight: 19 },
});
