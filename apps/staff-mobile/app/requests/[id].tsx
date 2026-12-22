import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { can } from '@aci/contracts';
import { useAuth } from '@/auth/auth-context';
import { api } from '@/lib/api';
import { sharePdf } from '@/lib/files';
import { day, PROFILE_STATUS } from '@/lib/athletes';
import { prettyPhone } from '@/lib/chats';
import { confirm } from '@/lib/confirm';
import { statusLabel } from '@/lib/format';
import { useOpenChat } from '@/lib/open-chat';
import { remindAbout } from '@/lib/remind-about';
import { isMember, nextSteps, REQUEST_STATUS, REQUESTS, SENT_VIA, type Step, type UniversityRequest } from '@/lib/requests';
import type { Page } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { usePoll } from '@/lib/use-poll';
import { Badge, Button, Card, ErrorState, Loader, Notice, Row } from '@/ui/components';
import { Field } from '@/ui/field';
import { Choice } from '@/ui/form';
import { Screen } from '@/ui/screen';
import { Text } from '@/ui/text';
import { colors, space } from '@/ui/theme';
import { useToast } from '@/ui/toast';

const STEP: Record<Step, string> = {
  START: 'Start checking',
  SENT: 'I sent it to the university',
  INTERESTED: 'The university is interested',
  CONVERT: 'Create the application',
  REOPEN: 'Open again',
  NOT_SELECTED: 'Not selected',
};

/** One athlete at one university: what is missing, our note, and the next step. The athlete is told on WhatsApp. */
export default function RequestScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user, phone } = useAuth();
  const toast = useToast();
  const chat = useOpenChat();
  const base = `${REQUESTS}/${id}`;
  const { data: r, error, refreshing, reload, refresh } = useApi<UniversityRequest>(base);
  usePoll(reload, 60_000);
  const [form, setForm] = useState<'SENT' | 'CONVERT' | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  if (!r) return error ? <ErrorState message={error.message} onRetry={reload} /> : <Loader />;
  const p = r.profile;
  const { steps, blocked } = nextSteps(r);
  const open = ['NEW', 'IN_REVIEW', 'SENT', 'INTERESTED'].includes(r.status);
  const mayCheck = can(user, 'athletes.verify') && phone?.phone.idChecks === 'APPROVED';
  const profile = p ? PROFILE_STATUS[p.status] : undefined;

  const run = async (what: string, fn: () => Promise<unknown>, done: string) => {
    if (busy) return false;
    setBusy(what);
    try {
      await fn();
      toast(done);
      return true;
    } catch (e) {
      toast((e as Error).message, 'error');
      return false;
    } finally {
      // Also after a refusal: the athlete or a colleague may have changed it
      await reload();
      setBusy(null);
    }
  };
  const save = (what: string, body: object, done: string) => run(what, () => api(base, { method: 'PATCH', body }), done);
  const step = async (s: Step) => {
    if (s === 'SENT' || s === 'CONVERT') return setForm(form === s ? null : s);
    if (s === 'START' || s === 'REOPEN') return void save(s, { status: 'IN_REVIEW' }, s === 'START' ? 'You are checking it now' : 'Opened again');
    const yes =
      s === 'INTERESTED'
        ? await confirm('The university is interested?', `${r.athleteName} gets a WhatsApp message now that ${r.universityName} is interested.`, 'Yes, tell the athlete')
        : await confirm('Mark as not selected?', `${r.athleteName} gets a WhatsApp message now that the application to ${r.universityName} was not selected.`, 'Not selected');
    if (yes && (await save(s, { status: s }, 'Saved. The athlete is told on WhatsApp.'))) setForm(null);
  };

  return (
    <Screen refreshing={refreshing} onRefresh={() => void refresh()}>
      <Stack.Screen options={{ title: r.athleteName }} />
      <Card title={r.athleteCode} right={<Badge label={REQUEST_STATUS[r.status].label} tone={REQUEST_STATUS[r.status].tone} />}>
        <Row label="University" value={r.universityName} />
        <Row label="Sport" value={r.sport ?? '—'} />
        <Row label="Mobile" value={prettyPhone(r.athletePhone)} />
        <Row label="Member" value={isMember(r) ? 'Yes, goes first' : 'No'} />
        <Row label="Applied" value={day(r.requestedAt)} last={!r.sentAt} />
        {r.sentAt ? <Row label="Sent" value={`${day(r.sentAt)} to ${r.sentTo ?? '—'}${r.sentVia ? ` (${SENT_VIA.find((v) => v.value === r.sentVia)?.label ?? r.sentVia})` : ''}`} last /> : null}
        <View style={{ gap: space.sm, marginTop: space.md }}>
          {can(user, 'inbox.use') ? <Button title="Open the WhatsApp chat" variant="secondary" loading={chat.opening} onPress={() => void chat.open(r.athletePhone)} /> : null}
          <Button title="Remind me" icon="alarm-outline" variant="secondary" onPress={() => remindAbout('REQUEST', id, `${r.athleteName}, ${r.universityName}`)} />
          <Button title="Open the athlete" variant="ghost" onPress={() => router.push({ pathname: '/athletes/[id]', params: { id: r.athleteProfileId } })} />
        </View>
      </Card>

      <Card title="Profile and documents" right={p ? <Badge label={profile?.label ?? statusLabel(p.status)} tone={profile?.tone} /> : undefined}>
        {!p ? <Text style={body}>The profile could not be read just now. Pull down to try again.</Text> : null}
        {p?.missing.length ? (
          <View style={{ gap: 7 }}>
            <Text style={{ fontSize: 14, fontWeight: '700' }}>The athlete still has to add:</Text>
            {p.missing.map((m) => (
              <Text key={m} style={{ fontSize: 15, lineHeight: 21 }}>
                • {m}
              </Text>
            ))}
          </View>
        ) : p ? (
          <Text style={body}>{p.status === 'VERIFIED' ? 'Everything is there and checked.' : `${p.verified} of ${p.documents} documents verified.`}</Text>
        ) : null}
        {r.docsAskedAt && p?.missing.length ? (
          <Text style={{ fontSize: 13.5, color: colors.slate500, marginTop: space.sm }}>
            Asked {r.docsAskCount === 1 ? 'once' : `${r.docsAskCount} times`}, last on {day(r.docsAskedAt)}.
          </Text>
        ) : null}
        <View style={{ gap: space.sm, marginTop: space.md }}>
          {p?.missing.length && open ? <Button title="Ask for it on WhatsApp" variant="secondary" loading={busy === 'ASK'} disabled={!!busy} onPress={() => void run('ASK', () => api(`${base}/ask-documents`, { method: 'POST' }), 'Asked on WhatsApp')} /> : null}
          {p?.status === 'VERIFIED' && ['NEW', 'IN_REVIEW', 'SENT'].includes(r.status) ? (
            <Button title="Share the summary PDF" icon="share-outline" variant="secondary" loading={busy === 'PDF'} disabled={!!busy} onPress={() => void run('PDF', () => sharePdf(`${base}/summary`, `${r.athleteCode}-summary.pdf`), 'The summary was opened')} />
          ) : null}
          {p?.status === 'SUBMITTED' && mayCheck ? <Button title="Check the documents" variant="secondary" onPress={() => router.push({ pathname: '/checks/[id]', params: { id: r.athleteProfileId } })} /> : null}
        </View>
      </Card>

      <Card title="Note for the team">
        <Field value={note ?? r.staffNote ?? ''} onChangeText={setNote} multiline maxLength={2000} placeholder="The athlete does not see this" accessibilityLabel="Note for the team" />
        {note !== null && note.trim() !== (r.staffNote ?? '') ? (
          <Button title="Save the note" variant="secondary" style={{ marginTop: space.sm }} loading={busy === 'NOTE'} disabled={!!busy} onPress={() => void save('NOTE', { staffNote: note }, 'Note saved').then((ok) => ok && setNote(null))} />
        ) : null}
      </Card>

      {steps.length ? (
        <Card title="Next step">
          <View style={{ gap: space.sm }}>
            {blocked ? <Text style={body}>It can go to the university once the profile is verified.</Text> : null}
            {steps.map((s, i) => (
              <View key={s} style={{ gap: space.md }}>
                <Button title={STEP[s]} variant={s === 'NOT_SELECTED' ? 'ghost' : i === 0 ? 'primary' : 'secondary'} loading={busy === s} disabled={!!busy} onPress={() => void step(s)} />
                {s === 'SENT' && form === 'SENT' ? <SentForm r={r} busy={busy === 'SAVE'} onSave={(sentTo, sentVia) => void save('SAVE', { status: 'SENT', sentTo, sentVia }, 'Saved. The athlete is told on WhatsApp.').then((ok) => ok && setForm(null))} /> : null}
                {s === 'CONVERT' && form === 'CONVERT' ? (
                  <ConvertForm r={r} busy={busy === 'SAVE'} onSave={(programId) => void run('SAVE', () => api(`${base}/convert`, { body: { programId } }), 'Application created').then((ok) => ok && setForm(null))} />
                ) : null}
              </View>
            ))}
          </View>
        </Card>
      ) : r.status === 'WITHDRAWN' ? (
        <Notice tone="gray" title="The athlete withdrew this request" />
      ) : (
        <Notice tone="green" title="The scholarship application is created">
          It goes on under Applications.
        </Notice>
      )}
      {r.applicationId && can(user, 'applications.read') ? <Button title="Open the application" onPress={() => router.push({ pathname: '/applications/[id]', params: { id: r.applicationId! } })} /> : null}
    </Screen>
  );
}

const body = { fontSize: 14.5, lineHeight: 21, color: colors.slate600 };

/** Records that staff sent the athlete to the university, and to whom. */
function SentForm({ r, busy, onSave }: { r: UniversityRequest; busy: boolean; onSave: (sentTo: string, sentVia: string) => void }) {
  const { data: u } = useApi<{ contactName: string | null; contactEmail: string | null; contactPhone: string | null }>(`/universities/${r.universityId}`);
  const [typed, setTyped] = useState<string | null>(null);
  const [via, setVia] = useState('EMAIL');
  const to = typed ?? [u?.contactName, u?.contactEmail, u?.contactPhone].filter(Boolean).join(', ');
  return (
    <View style={{ gap: space.md, paddingBottom: space.md }}>
      <Text style={body}>Send the summary to the university first, with “Share the summary PDF” above. This only records it, and {r.athleteName} gets a WhatsApp message that the application was sent.</Text>
      <Field label="Who received it" value={to} onChangeText={setTyped} maxLength={200} placeholder="Name, email or phone" />
      <Choice label="How" options={SENT_VIA} value={via} onChange={setVia} />
      <Button title="Save and tell the athlete" loading={busy} disabled={!to.trim()} onPress={() => onSave(to.trim(), via)} />
    </View>
  );
}

/** Makes a normal application in a scholarship this university has listed. */
function ConvertForm({ r, busy, onSave }: { r: UniversityRequest; busy: boolean; onSave: (programId: string) => void }) {
  const programs = useApi<Page<{ id: string; name: string; academicYear: string }>>('/programs', { universityId: r.universityId, status: 'PUBLISHED', pageSize: 100 });
  const [picked, setPicked] = useState<string | null>(null);
  if (!programs.data) return programs.error ? <ErrorState message={programs.error.message} onRetry={programs.reload} /> : <Loader />;
  if (!programs.data.items.length) return <Text style={[body, { paddingBottom: space.md }]}>{r.universityName} has no scholarship listed. An admin can enter what the university offered in the web portal, under University requests.</Text>;
  return (
    <View style={{ gap: space.md, paddingBottom: space.md }}>
      <Choice label={`Scholarship at ${r.universityName}`} options={programs.data.items.map((p) => ({ value: p.id, label: `${p.name}, ${p.academicYear}` }))} value={picked} onChange={setPicked} />
      <Button title="Create the application" loading={busy} disabled={!picked} onPress={() => onSave(picked!)} />
      <Text style={{ fontSize: 13.5, lineHeight: 19, color: colors.slate500 }}>Did the university offer other terms? An admin can enter them in the web portal.</Text>
    </View>
  );
}
