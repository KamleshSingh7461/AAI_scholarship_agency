import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { api } from '@/lib/api';
import { confirm } from '@/lib/confirm';
import { allowReminders } from '@/lib/push';
import { dayChoices, dayName, dueText, quickTimes, REMINDERS, sameDay, timeChoices, type About, type ReminderList } from '@/lib/reminders';
import { useApi } from '@/lib/use-api';
import { Button, Card, EmptyState, ErrorState, Loader } from '@/ui/components';
import { Chips } from '@/ui/chips';
import { Field } from '@/ui/field';
import { Screen } from '@/ui/screen';
import { Text } from '@/ui/text';
import { colors, space } from '@/ui/theme';
import { useToast } from '@/ui/toast';

const IDEAS: Record<About | 'NONE', string[]> = {
  CHAT: ['Write again', 'Call back', 'Ask for the documents'],
  ATHLETE: ['Ask for the missing documents', 'Call the athlete', 'Look at the profile again'],
  REQUEST: ['Ask the university for an answer', 'Send the profile', 'Tell the athlete how it goes'],
  NONE: ['Call back', 'Send the report'],
};
const EXACT = 'exact';
const timeName = (min: number) => new Date(2000, 0, 1, 0, min).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });

/** Sets a new reminder, or changes one (`id`). */
export default function EditReminder() {
  const p = useLocalSearchParams<{ id?: string; about?: About; aboutId?: string; label?: string }>();
  const toast = useToast();
  const list = useApi<ReminderList>(p.id ? REMINDERS : null);
  const old = list.data?.open.find((r) => r.id === p.id);
  const [now] = useState(() => new Date());
  const [note, setNote] = useState('');
  const [at, setAt] = useState<Date | null>(null);
  const [exact, setExact] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!old) return;
    setNote(old.note);
    setAt(new Date(old.dueAt));
    // Only once, so that typing is never replaced
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [old?.id]);

  if (p.id && !list.data) return list.error ? <ErrorState message={list.error.message} onRetry={list.reload} /> : <Loader />;
  if (p.id && !old) {
    return (
      <Screen>
        <EmptyState title="Already finished" body="This reminder is done or was deleted." />
      </Screen>
    );
  }

  const about = old?.about ?? p.about ?? null;
  const label = old?.label ?? p.label;
  const quick = quickTimes(now);
  const minutes = at ? at.getHours() * 60 + at.getMinutes() : null;
  const pick = (day: Date, min: number) => setAt(new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, min));
  const run = async (fn: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try {
      await fn();
      toast(done);
      router.back();
    } catch (e) {
      toast((e as Error).message, 'error');
      setBusy(false);
    }
  };
  const save = () =>
    run(async () => {
      const dueAt = at!.toISOString();
      if (old) await api(`${REMINDERS}/${old.id}`, { method: 'PATCH', body: { note, ...(dueAt === new Date(old.dueAt).toISOString() ? {} : { dueAt }) } });
      else await api(REMINDERS, { method: 'POST', body: { note, dueAt, ...(p.about && p.aboutId ? { about: p.about, aboutId: p.aboutId, label: p.label || undefined } : {}) } });
      await allowReminders().catch(() => undefined);
    }, 'Reminder saved');
  const remove = async () => {
    if (await confirm('Delete this reminder?', 'It cannot be brought back.', 'Delete')) await run(() => api(`${REMINDERS}/${old!.id}`, { method: 'DELETE' }), 'Reminder deleted');
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: old ? 'Change reminder' : 'New reminder' }} />
      <Card>
        {label ? <Text style={{ fontSize: 14.5, color: colors.slate600, marginBottom: space.md }}>About {label}</Text> : null}
        <View style={{ gap: space.md }}>
          <Field label="What to do" value={note} onChangeText={setNote} maxLength={300} multiline placeholder="For example: call back" style={{ minHeight: 72 }} />
          {note ? null : <Chips wrap value={null} onChange={setNote} options={IDEAS[about ?? 'NONE'].map((x) => ({ value: x, label: x }))} />}
        </View>
      </Card>
      <Card title="When">
        <View style={{ gap: space.md }}>
          <Chips
            wrap
            value={exact ? EXACT : (quick.find((q) => q.at.getTime() === at?.getTime())?.label ?? null)}
            onChange={(v) => {
              setExact(v === EXACT);
              const q = quick.find((x) => x.label === v);
              if (q) setAt(q.at);
            }}
            options={[...quick.map((q) => ({ value: q.label, label: q.label })), { value: EXACT, label: 'Choose day and time' }]}
          />
          {exact ? (
            <>
              <Chips value={at ? (dayChoices(now).find((d) => sameDay(d, at))?.toISOString() ?? null) : null} onChange={(v) => pick(new Date(v), minutes ?? 600)} options={dayChoices(now).map((d) => ({ value: d.toISOString(), label: dayName(d, now) }))} />
              <Chips value={minutes === null ? null : String(minutes)} onChange={(v) => pick(at ?? now, Number(v))} options={timeChoices.map((m) => ({ value: String(m), label: timeName(m) }))} />
            </>
          ) : null}
          <Text style={{ fontSize: 15, fontWeight: '700' }}>{at ? dueText(at, now) : 'Choose a time'}</Text>
        </View>
      </Card>
      <Button title="Save" loading={busy} disabled={!note.trim() || !at} onPress={() => void save()} />
      {old ? <Button title="Delete" variant="ghost" onPress={() => void remove()} /> : null}
    </Screen>
  );
}
