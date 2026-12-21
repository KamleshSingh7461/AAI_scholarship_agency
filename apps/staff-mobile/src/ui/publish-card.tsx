import { useState } from 'react';
import { View } from 'react-native';
import { can, hasRole } from '@aci/contracts';
import { useAuth } from '@/auth/auth-context';
import { APP } from '@/lib/app-info';
import { api } from '@/lib/api';
import { fieldName, fieldValue, isLive, pictures, type Publishable } from '@/lib/catalogue';
import { ago } from '@/lib/format';
import { Button, Card, Notice } from './components';
import { Field } from './field';
import { Picture } from './form';
import { Text } from './text';
import { colors, space } from './theme';
import { useToast } from './toast';

/** Whether this person may approve what these people prepared. The server decides the same way. */
export function useSecondPerson(preparedBy: (string | null)[]) {
  const { user } = useAuth();
  const own = !!user && preparedBy.includes(user.id);
  return { blocked: own && !hasRole(user, 'SUPER_ADMIN'), needsReason: own && hasRole(user, 'SUPER_ADMIN') };
}
export const REASON_MIN = 10;

const Value = ({ name, value, currency }: { name: string; value: unknown; currency?: string }) => {
  const shown = pictures(name, value);
  if (!shown.length) return <Text style={{ fontSize: 14.5, lineHeight: 21 }}>{fieldValue(name, value, currency)}</Text>;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
      {shown.map((u) => (
        <Picture key={u} url={u} label={fieldName(name)} />
      ))}
    </View>
  );
};

/**
 * What waits to go on the public website, and the buttons for it: the person who prepared it sends it, a second person
 * publishes it or sends it back. Shows nothing when all is published.
 */
export function PublishCard({ kind, item, onDone }: { kind: 'universities' | 'programs'; item: Publishable; onDone: () => Promise<unknown> }) {
  const { user } = useAuth();
  const toast = useToast();
  const [step, setStep] = useState<'publish' | 'return' | null>(null);
  const [solo, setSolo] = useState('');
  const [noAllocation, setNoAllocation] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const { blocked, needsReason } = useSecondPerson(item.preparedByIds);

  const live = isLive(item);
  const changes = Object.entries(item.pendingChanges ?? {});
  if (item.status === 'ARCHIVED' || (live && !changes.length)) return null;
  const mayPublish = can(user, 'catalogue.publish');
  const allocation = item.pendingChanges && 'allocationId' in item.pendingChanges ? item.pendingChanges.allocationId : item.allocationId;
  const askAllocation = kind === 'programs' && !item.publishedAt && !allocation;

  const post = async (action: 'submit' | 'publish' | 'return', body: object, done: string) => {
    setBusy(true);
    try {
      await api(`/${kind}/${item.id}/${action}`, { body });
      toast(done);
      setStep(null);
      setNote('');
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      // Also after a refusal: it may have changed since this screen was opened
      await onDone();
      setBusy(false);
    }
  };
  // The version is the one on this screen: nobody publishes an edit they have not seen
  const publish = () =>
    post('publish', { version: item.updatedAt, ...(needsReason ? { soloReason: solo.trim() } : {}), ...(askAllocation ? { noAllocationReason: noAllocation.trim() } : {}) }, live ? 'The changes are on the website' : 'Published');

  return (
    <Card title={changes.length ? 'Changes waiting for approval' : item.submittedAt ? 'Waiting for approval' : 'Not public yet'}>
      <View style={{ gap: space.md }}>
        {item.returnNote ? (
          <Notice tone="red" title="Sent back">
            {item.returnNote}
          </Notice>
        ) : null}
        <Text style={{ fontSize: 14.5, lineHeight: 21, color: colors.slate600 }}>
          {item.submittedAt ? `Sent for approval ${ago(item.submittedAt)}. ` : item.returnNote ? 'Correct it and send it again. ' : ''}
          {changes.length ? `The website shows the old version until ${APP.oneUniversity ? 'Alumni Connect India' : 'somebody else'} approves these changes.` : APP.oneUniversity ? 'Alumni Connect India checks it and publishes it.' : 'Somebody other than the person who prepared it has to publish it.'}
          {mayPublish && blocked ? ' You prepared this, so another admin has to approve it.' : ''}
        </Text>
        {changes.map(([k, v]) => (
          <View key={k} style={{ gap: 4, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: space.md }}>
            <Text style={{ fontSize: 14.5, fontWeight: '800' }}>{fieldName(k)}</Text>
            <Text style={{ fontSize: 12.5, color: colors.slate500 }}>Now</Text>
            <Value name={k} value={(item as unknown as Record<string, unknown>)[k]} currency={item.currency} />
            <Text style={{ fontSize: 12.5, color: colors.slate500 }}>New</Text>
            <Value name={k} value={v} currency={item.currency} />
          </View>
        ))}

        {step === 'publish' ? (
          <>
            {askAllocation ? <Field label="No seat allocation is chosen. Why?" hint={`At least ${REASON_MIN} characters. Better: choose it with Edit.`} multiline maxLength={1000} value={noAllocation} onChangeText={setNoAllocation} /> : null}
            {needsReason ? <Field label="You prepared this yourself. Why is nobody else checking it?" hint={`At least ${REASON_MIN} characters. It is kept in the activity log.`} multiline maxLength={1000} value={solo} onChangeText={setSolo} /> : null}
            <Text style={{ fontSize: 14.5, lineHeight: 21 }}>Athletes and parents see it on the public website straight away.</Text>
            <Button title={live ? 'Approve the changes' : 'Publish now'} loading={busy} disabled={(needsReason && solo.trim().length < REASON_MIN) || (askAllocation && noAllocation.trim().length < REASON_MIN)} onPress={() => void publish()} />
            <Button title="Cancel" variant="ghost" onPress={() => setStep(null)} />
          </>
        ) : step === 'return' ? (
          <>
            <Field label="What has to change?" multiline maxLength={1000} value={note} onChangeText={setNote} autoFocus />
            <Button title="Send back" loading={busy} disabled={note.trim().length < 3} onPress={() => void post('return', { note: note.trim() }, 'Sent back')} />
            <Button title="Cancel" variant="ghost" onPress={() => setStep(null)} />
          </>
        ) : (
          <>
            {!item.submittedAt && !live && !changes.length && can(user, 'catalogue.edit', kind === 'programs' ? 'catalogue.propose' : 'universities.profile') ? <Button title="Send for approval" loading={busy} onPress={() => void post('submit', {}, 'Sent for approval')} /> : null}
            {mayPublish && !blocked ? <Button title={live ? 'Approve the changes' : 'Publish'} variant={item.submittedAt ? 'primary' : 'secondary'} onPress={() => setStep('publish')} /> : null}
            {mayPublish && item.submittedAt ? <Button title="Send back" variant="secondary" onPress={() => setStep('return')} /> : null}
          </>
        )}
      </View>
    </Card>
  );
}
