import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { api } from '@/lib/api';
import { ABOUT_LABEL, aboutPath, dueText, REMINDERS, type Reminder } from '@/lib/reminders';
import { useReminders } from '@/lib/use-reminders';
import { Text } from './text';
import { colors, space, tones } from './theme';
import { useToast } from './toast';

/** Tick to finish, tap to change, and a way to the chat, athlete or request it is about. */
export function ReminderRow({ r, first }: { r: Reminder; first?: boolean }) {
  const { reload, now } = useReminders();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const done = !!r.doneAt;
  const late = !done && new Date(r.dueAt) <= now;
  const tick = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await api(`${REMINDERS}/${r.id}`, { method: 'PATCH', body: { done: !done } });
      toast(done ? 'Open again' : 'Done');
      await reload();
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={[st.row, !first && st.rule]}>
      <Pressable onPress={() => void tick()} hitSlop={10} accessibilityRole="checkbox" accessibilityState={{ checked: done, busy }} accessibilityLabel={`Done: ${r.note}`}>
        <Ionicons name={done || busy ? 'checkmark-circle' : 'ellipse-outline'} size={27} color={done || busy ? tones.green.rule : colors.slate400} />
      </Pressable>
      <View style={{ flex: 1, gap: 3 }}>
        <Pressable disabled={done} onPress={() => router.push({ pathname: '/reminders/edit', params: { id: r.id } })} accessibilityRole="button" accessibilityLabel={`Change: ${r.note}`} style={{ gap: 3 }}>
          <Text style={[{ fontSize: 16, fontWeight: '600', lineHeight: 21 }, done && { color: colors.slate500, textDecorationLine: 'line-through' }]}>{r.note}</Text>
          {r.label ? <Text style={{ fontSize: 14, color: colors.slate600 }}>{r.label}</Text> : null}
          <Text style={{ fontSize: 13.5, color: late ? tones.red.fg : colors.slate500, fontWeight: late ? '700' : '400' }}>{`${late ? 'Was due ' : ''}${dueText(r.dueAt, now)}`}</Text>
        </Pressable>
        {r.about && r.aboutId && !done ? (
          <Text accessibilityRole="link" onPress={() => router.push(aboutPath(r.about!, r.aboutId!))} style={{ alignSelf: 'flex-start', paddingVertical: 6, fontSize: 14.5, fontWeight: '700', color: colors.data }}>
            {ABOUT_LABEL[r.about]}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.md, paddingHorizontal: space.lg, paddingVertical: 13 },
  rule: { borderTopWidth: 1, borderTopColor: colors.line },
});
