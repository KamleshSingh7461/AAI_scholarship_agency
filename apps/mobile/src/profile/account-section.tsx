import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useState, type ComponentProps } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useAuth } from '@/auth/auth-context';
import { ATHLETE_PORTAL_URL } from '@/lib/config';
import { requestAccountDeletion } from '@/lib/links';
import type { AthleteProfile } from '@/lib/types';
import { Button } from '@/ui/components';
import { Display, Eyebrow, Text } from '@/ui/text';
import { colors, fonts, space } from '@/ui/theme';
import { useToast } from '@/ui/toast';

type IconName = ComponentProps<typeof Ionicons>['name'];

/** Account settings at the bottom of the athlete profile: contact details, support, web portal, log out, deletion. */
export function AccountSection({ p }: { p: AthleteProfile }) {
  const router = useRouter();
  const toast = useToast();
  const { user, signOut } = useAuth();
  const [signingOut, setSigningOut] = useState(false);
  const phone = user?.phone ?? p.phone;
  return (
    <View>
      <Eyebrow color={colors.brand600}>Settings</Eyebrow>
      <Display size={26} style={{ marginTop: 4 }}>
        Account
      </Display>
      <View style={st.rule} />
      <View style={st.list}>
        <InfoRow icon="call-outline" label="Mobile" value={phone} />
        {p.email ? <InfoRow icon="mail-outline" label="Email" value={p.email} /> : null}
        {p.sports?.primarySport ? <InfoRow icon="medal-outline" label="Sport" value={p.sports.primarySport} /> : null}
      </View>
      <View style={[st.list, { marginTop: space.md }]}>
        <LinkRow icon="chatbubbles-outline" title="Contact support" onPress={() => router.push('/contact')} />
        <LinkRow icon="open-outline" title="Open the athlete portal" sub="The same account on the web" onPress={() => WebBrowser.openBrowserAsync(ATHLETE_PORTAL_URL)} />
        <LinkRow
          icon="log-out-outline"
          title={signingOut ? 'Logging out…' : 'Log out'}
          danger
          onPress={async () => {
            if (signingOut) return;
            setSigningOut(true);
            await signOut();
            toast('You are logged out', 'info');
            router.dismissTo('/');
          }}
        />
      </View>
      <View style={{ marginTop: space.sm }}>
        <Button title="Request account deletion" variant="ghost" onPress={() => requestAccountDeletion({ phone, athleteCode: p.athleteCode, signedIn: true })} />
      </View>
    </View>
  );
}

function InfoRow({ icon, label, value }: { icon: IconName; label: string; value: string }) {
  return (
    <View style={st.row}>
      <Ionicons name={icon} size={18} color={colors.slate500} />
      <Text style={st.rowLabel}>{label}</Text>
      <Text style={st.rowValue} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

function LinkRow({ icon, title, sub, onPress, danger }: { icon: IconName; title: string; sub?: string; onPress: () => void; danger?: boolean }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [st.row, pressed && { backgroundColor: colors.slate50 }]} accessibilityRole="button" accessibilityLabel={title}>
      <Ionicons name={icon} size={18} color={danger ? colors.brand600 : colors.slate500} />
      <View style={{ flex: 1 }}>
        <Text style={[st.linkTitle, danger && { color: colors.brand600 }]}>{title}</Text>
        {sub ? <Text style={st.small}>{sub}</Text> : null}
      </View>
      <Ionicons name="chevron-forward" size={16} color={colors.slate400} />
    </Pressable>
  );
}

const st = StyleSheet.create({
  rule: { width: 32, height: 4, borderRadius: 2, backgroundColor: colors.brand600, marginTop: space.sm, marginBottom: space.lg },
  list: { backgroundColor: colors.chalk, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  rowLabel: { fontSize: 14, color: colors.slate500, width: 64 },
  rowValue: { flex: 1, fontSize: 14, fontFamily: fonts.semibold, color: colors.ink, textAlign: 'right' },
  linkTitle: { fontSize: 15, fontFamily: fonts.bold, color: colors.ink },
  small: { color: colors.slate500, fontSize: 12.5 },
});
