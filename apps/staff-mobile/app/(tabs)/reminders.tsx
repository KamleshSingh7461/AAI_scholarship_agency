import { router } from 'expo-router';
import { useState } from 'react';
import { GROUP, type Group } from '@/lib/reminders';
import { useReminders } from '@/lib/use-reminders';
import { Button, Card, EmptyState, ErrorState, Loader } from '@/ui/components';
import { Section } from '@/ui/kpi';
import { ReminderRow } from '@/ui/reminder-row';
import { Screen } from '@/ui/screen';

/** Follow-ups this person set for themselves: what is due first. */
export default function Reminders() {
  const { data, error, groups, reload, refresh, refreshing } = useReminders();
  const [showDone, setShowDone] = useState(false);
  if (!data) return error ? <ErrorState message={error.message} onRetry={reload} /> : <Loader />;
  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <Button title="New reminder" icon="add" onPress={() => router.push('/reminders/edit')} />
      {data.open.length ? null : <EmptyState title="No reminders" body="Set one here, or tap “Remind me” on a chat, an athlete or a request." />}
      {(Object.keys(GROUP) as Group[]).map((g) =>
        groups[g].length ? (
          <Section key={g} title={GROUP[g]} note={String(groups[g].length)}>
            <Card style={{ padding: 0 }}>
              {groups[g].map((r, i) => (
                <ReminderRow key={r.id} r={r} first={i === 0} />
              ))}
            </Card>
          </Section>
        ) : null,
      )}
      {data.done.length ? <Button title={showDone ? 'Hide finished' : 'Show finished'} variant="ghost" onPress={() => setShowDone((v) => !v)} /> : null}
      {showDone && data.done.length ? (
        <Card style={{ padding: 0 }}>
          {data.done.map((r, i) => (
            <ReminderRow key={r.id} r={r} first={i === 0} />
          ))}
        </Card>
      ) : null}
    </Screen>
  );
}
