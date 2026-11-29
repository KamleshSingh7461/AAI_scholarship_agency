import { Ionicons } from '@expo/vector-icons';
import { Stack, useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Display, Eyebrow, Text } from '@/ui/text';
import { api } from '@/lib/api';
import type { MeResponse } from '@/lib/types';
import { useMe } from '@/profile/use-me';
import { Badge, Button, ErrorState, Loader, Notice } from '@/ui/components';
import { colors, radius, space } from '@/ui/theme';
import { useToast } from '@/ui/toast';

/** The 4-step athlete sign-up, one screen per step. Progress is saved after each step. */
export default function ProfileHub() {
  const router = useRouter();
  const me = useMe();
  const toast = useToast();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!me.data) return me.error ? <ErrorState message={me.error.message} onRetry={me.reload} /> : <Loader />;
  const { profile: p, completeness: c } = me.data;
  const hasRef1 = p.references.some((r) => r.position === 1);
  const steps: { n: string; title: string; sub: string; done: boolean; href: Href }[] = [
    { n: '1', title: 'Personal info', sub: 'Name, date of birth, photo, address', done: c.steps.personal, href: '/profile/personal' },
    { n: '2', title: 'Academic info', sub: '10th, 12th and graduation', done: c.steps.academic, href: '/profile/academic' },
    { n: '3', title: 'Sports metrics', sub: 'Sport, physical metrics, medals', done: c.steps.sports, href: '/profile/sports' },
    {
      n: '4a',
      title: 'Documents',
      sub: c.missingDocuments.length ? `${c.missingDocuments.length} required document${c.missingDocuments.length > 1 ? 's' : ''} missing` : 'ID, date of birth and address proof, photo',
      done: c.missingDocuments.length === 0,
      href: '/profile/documents',
    },
    { n: '4b', title: 'References', sub: 'A coach, trainer or teacher who knows you', done: hasRef1, href: '/profile/references' },
  ];
  const doneCount = steps.filter((s) => s.done).length;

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
      <View>
        <Eyebrow color={colors.brand600}>{me.locked ? 'Profile' : `${doneCount} of ${steps.length} done · saved after each step`}</Eyebrow>
        <View style={st.statusRow}>
          <Display size={34} style={{ flexShrink: 1 }}>Your athlete profile</Display>
          <Badge status={p.status} />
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

      <View style={st.list}>
        {steps.map((s, i) => (
          <Pressable
            key={s.n}
            onPress={() => router.push(s.href)}
            style={({ pressed }) => [st.step, i > 0 && st.stepBorder, pressed && { backgroundColor: colors.slate50 }]}
            accessibilityRole="button"
            accessibilityLabel={`${s.title}, ${s.done ? 'done' : 'to do'}`}
          >
            <View style={[st.num, s.done && st.numDone]}>
              {s.done ? <Ionicons name="checkmark" size={18} color={colors.chalk} /> : <Text style={st.numText}>{s.n}</Text>}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={st.stepTitle}>{s.title}</Text>
              <Text style={st.stepSub}>{s.sub}</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.slate400} />
          </Pressable>
        ))}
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
    </ScrollView>
  );
}

const st = StyleSheet.create({
  wrap: { padding: space.lg, gap: space.lg, paddingBottom: space.xxl },
  eyebrow: { color: colors.brand600, fontSize: 12, fontWeight: '800', letterSpacing: 1.1, textTransform: 'uppercase' },
  statusRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm, marginTop: 4 },
  title: { fontSize: 24, fontWeight: '800', color: colors.ink, flexShrink: 1 },
  list: { backgroundColor: colors.white, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.slate200, overflow: 'hidden' },
  step: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.lg },
  stepBorder: { borderTopWidth: 1, borderTopColor: colors.slate100 },
  num: { width: 34, height: 34, borderRadius: 4, borderWidth: 1.5, borderColor: colors.slate300, alignItems: 'center', justifyContent: 'center' },
  numDone: { backgroundColor: colors.brand600, borderColor: colors.brand600 },
  numText: { fontSize: 13, fontWeight: '800', color: colors.slate600 },
  stepTitle: { fontSize: 16, fontWeight: '700', color: colors.ink },
  stepSub: { fontSize: 13, color: colors.slate500, marginTop: 2 },
  chev: { fontSize: 24, color: colors.slate400 },
  missing: { backgroundColor: colors.white, borderRadius: radius.md, borderWidth: 1, borderColor: colors.slate200, padding: space.lg, gap: 4 },
  missingTitle: { fontSize: 14, fontWeight: '700', color: colors.ink, marginBottom: 4 },
  missingItem: { fontSize: 13, color: colors.slate600, lineHeight: 19 },
});
