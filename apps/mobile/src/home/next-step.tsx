import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import type { ComponentProps } from 'react';
import { StyleSheet, View } from 'react-native';
import { date, daysUntil, statusLabel } from '@/lib/format';
import type { Application, Award, Envelope, MeResponse } from '@/lib/types';
import { PressableScale, Shimmer } from '@/ui/motion';
import { Display, Eyebrow, Text } from '@/ui/text';
import { colors, radius, shadow, space } from '@/ui/theme';

type IconName = ComponentProps<typeof Ionicons>['name'];
interface Step {
  eyebrow: string;
  title: string;
  body: string;
  cta: string;
  href: Href | 'portal';
  icon: IconName;
  tone: 'red' | 'ink' | 'green';
  progress?: { done: number; total: number };
}

const LIVE = ['SUBMITTED', 'UNDER_REVIEW', 'FORWARDED_TO_UNIVERSITY', 'UNIVERSITY_APPROVED', 'AGREEMENTS_PENDING', 'PAYMENT_PENDING'];

/** Works out the single most useful thing for this athlete to do next. */
export function nextStep(me: MeResponse, apps: Application[], awards: Award[], envelopes: Envelope[]): Step {
  const p = me.profile;
  const c = me.completeness;
  const toSign = envelopes.filter((e) => e.status === 'SENT' || e.status === 'VIEWED');
  const award = awards.find((a) => ['ACTIVE', 'RENEWAL_DUE', 'SUSPENDED', 'PENDING_SIGNATURE'].includes(a.status));
  const renewal = award?.progress?.nextRenewal;

  if (toSign.length)
    return { eyebrow: 'Action needed', title: `Sign ${toSign.length} agreement${toSign.length > 1 ? 's' : ''}`, body: 'Your scholarship starts (or continues) once you sign.', cta: 'Review and sign', href: '/agreements', icon: 'create-outline', tone: 'red' };
  if (renewal && ['DUE', 'OVERDUE', 'SUSPENDED'].includes(renewal.status))
    return {
      eyebrow: renewal.status === 'DUE' ? `Due in ${daysUntil(renewal.dueDate)} days` : 'Overdue',
      title: `Renew Year ${renewal.yearNumber}`,
      body: 'Register and sign again to keep your scholarship this year.',
      cta: 'Renew now',
      href: '/renewals',
      icon: 'refresh',
      tone: 'red',
    };
  // Not applied yet: choosing a university comes before any form.
  if (!c.apply.ready && ['DRAFT', 'CHANGES_REQUESTED'].includes(p.status) && !apps.length)
    return { eyebrow: 'Start here', title: 'Choose a university', body: 'Apply free with one short form. ID documents come later.', cta: 'Find a university', href: '/scholarships', icon: 'school-outline', tone: 'red' };
  if (p.status === 'DRAFT') {
    const { percent, remaining } = c.progress;
    return {
      eyebrow: `Profile ${percent}% complete`,
      title: 'Finish your profile',
      body: remaining.length
        ? me.verification.canStart && !p.identity
          ? 'Verify with Aadhaar and most of it is filled in for you.'
          : `Still needed: ${remaining.slice(0, 2).map((x) => x.label).join(', ')}${remaining.length > 2 ? '…' : ''}`
        : 'Everything is filled in. Submit it for review.',
      cta: remaining.length ? 'Continue' : 'Review and submit',
      href: '/profile',
      icon: 'person-outline',
      tone: 'red',
      progress: { done: Math.floor(percent / 10), total: 10 },
    };
  }
  if (p.status === 'CHANGES_REQUESTED')
    return { eyebrow: 'Our team replied', title: 'Update your profile', body: p.reviewRemarks ?? 'Please check your details and documents.', cta: 'Update profile', href: '/profile', icon: 'chatbox-ellipses-outline', tone: 'red' };
  const toConfirm = apps.find((a) => a.toConfirm);
  if (toConfirm)
    return {
      eyebrow: 'Action needed',
      title: 'Confirm your application',
      body: `${toConfirm.universityName}: choose your course and accept the fee terms.`,
      cta: 'Confirm now',
      href: { pathname: '/application/[id]', params: { id: toConfirm.id } },
      icon: 'checkmark-done-outline',
      tone: 'red',
    };
  const live = apps.find((a) => LIVE.includes(a.status));
  if (live)
    return {
      eyebrow: live.applicationNo,
      title: statusLabel(live.status),
      body: `${live.programName} · ${live.universityName}`,
      cta: 'Track application',
      href: { pathname: '/application/[id]', params: { id: live.id } },
      icon: 'pulse-outline',
      tone: live.status === 'AGREEMENTS_PENDING' || live.status === 'UNIVERSITY_APPROVED' ? 'green' : 'ink',
    };
  if (award && renewal)
    return {
      eyebrow: `Scholarship ${statusLabel(award.status).toLowerCase()}`,
      title: `Year ${renewal.yearNumber} renewal on ${date(renewal.dueDate)}`,
      body: `${award.universityName}. We will remind you on WhatsApp 30 days before.`,
      cta: 'See renewals',
      href: '/renewals',
      icon: 'trophy-outline',
      tone: 'green',
    };
  if (p.status === 'SUBMITTED' || p.status === 'VERIFIED')
    return { eyebrow: 'You are ready', title: 'Apply to a scholarship', body: 'Your profile is in. Applying is free.', cta: 'Browse scholarships', href: '/scholarships', icon: 'trophy-outline', tone: 'ink' };
  return { eyebrow: 'Your scholarship', title: 'See your dashboard', body: 'Profile, applications and award in one place.', cta: 'Open', href: '/me', icon: 'person-circle-outline', tone: 'ink' };
}

export function NextStepCard({ step, onPortal }: { step: Step; onPortal: () => void }) {
  const router = useRouter();
  const bg = step.tone === 'red' ? colors.brand600 : step.tone === 'green' ? colors.accent700 : colors.ink;
  return (
    <PressableScale
      onPress={() => (step.href === 'portal' ? onPortal() : router.push(step.href))}
      style={[st.card, { backgroundColor: bg }]}
      accessibilityRole="button"
      accessibilityLabel={`${step.title}. ${step.cta}`}
    >
      <View style={st.top}>
        <View style={st.icon}>
          <Ionicons name={step.icon} size={22} color={colors.chalk} />
        </View>
        <Eyebrow color="rgba(255,253,248,0.8)" style={{ flex: 1 }}>
          {step.eyebrow}
        </Eyebrow>
      </View>
      <Display size={30} color={colors.chalk} style={{ marginTop: space.md }}>
        {step.title}
      </Display>
      <Text style={st.body} numberOfLines={2}>
        {step.body}
      </Text>
      {step.progress ? (
        <View style={{ marginTop: space.md }}>
          <SplitsOnColour done={step.progress.done} total={step.progress.total} />
        </View>
      ) : null}
      <View style={st.cta}>
        <Text style={st.ctaText}>{step.cta}</Text>
        <Ionicons name="arrow-forward" size={18} color={colors.ink} />
      </View>
    </PressableScale>
  );
}

function SplitsOnColour({ done, total }: { done: number; total: number }) {
  return (
    <View style={{ flexDirection: 'row', gap: 3 }}>
      {Array.from({ length: total }, (_, i) => (
        <View key={i} style={{ flex: 1, height: 6, backgroundColor: i < done ? colors.chalk : 'rgba(255,253,248,0.25)' }} />
      ))}
    </View>
  );
}

export function NextStepSkeleton() {
  return (
    <View style={[st.card, { backgroundColor: colors.ink, gap: space.md }]}>
      <Shimmer dark style={{ width: 120, height: 12 }} />
      <Shimmer dark style={{ width: '80%', height: 28 }} />
      <Shimmer dark style={{ width: '60%', height: 14 }} />
      <Shimmer dark style={{ width: 160, height: 40, borderRadius: radius.sm }} />
    </View>
  );
}

export type { Step };

const st = StyleSheet.create({
  card: { borderRadius: radius.md, padding: space.xl, ...shadow },
  top: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  icon: { width: 40, height: 40, borderRadius: radius.sm, backgroundColor: 'rgba(255,253,248,0.16)', alignItems: 'center', justifyContent: 'center' },
  body: { color: 'rgba(255,253,248,0.85)', fontSize: 14.5, lineHeight: 21, marginTop: space.sm },
  cta: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: space.sm, backgroundColor: colors.chalk, borderRadius: radius.sm, paddingHorizontal: space.lg, minHeight: 44, marginTop: space.lg },
  ctaText: { fontSize: 15, fontWeight: '800', color: colors.ink },
});
