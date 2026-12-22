'use client';
import { useEffect, useState } from 'react';
import { apiPut, relative } from '@aci/web-shared';
import { useApi } from '@aci/web-shared/hooks';
import { Alert, Badge, Button, Card, Field, PageLoader, Table, Td, Textarea, Th, useToast } from '@aci/web-shared/ui';

interface Member {
  userId: string;
  name: string;
  role: string;
  email: string | null;
  inRotation: boolean;
  available: boolean;
  lastAssignedAt: string | null;
  assignedCount: number;
  assignedThisWeek: number;
  openChats: number;
}
interface RoutingData {
  enabled: boolean;
  ccEmails: string[];
  fallbackEmail: string;
  emailProvider: string;
  updatedByName: string | null;
  updatedAt: string | null;
  members: Member[];
  nextUserId: string | null;
}

/** Admin → WhatsApp → Enquiry routing: who gets WhatsApp enquiries, round robin, with an email thread each. */
export function Routing() {
  const toast = useToast();
  const { data, mutate, error } = useApi<RoutingData>('/notifications/whatsapp/routing');
  const [cc, setCc] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    if (data) setCc(data.ccEmails.join('\n'));
  }, [data]);

  if (error) return <Alert tone="error">{(error as Error).message}</Alert>;
  if (!data) return <PageLoader />;

  const save = async (body: Partial<{ enabled: boolean; ccEmails: string[]; members: { userId: string; inRotation?: boolean; available?: boolean }[] }>, done: string, key: string) => {
    setBusy(key);
    try {
      await mutate(await apiPut<RoutingData>('/notifications/whatsapp/routing', body), { revalidate: false });
      toast.success(done);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const inRotation = data.members.filter((m) => m.inRotation);
  const available = inRotation.filter((m) => m.available && m.email);
  const ccList = cc
    .split(/[,;\n]/)
    .map((s) => s.trim())
    .filter(Boolean);
  const ccChanged = ccList.join(',').toLowerCase() !== data.ccEmails.join(',');

  return (
    <div className="space-y-6">
      <Card
        title="WhatsApp enquiry routing"
        subtitle="When the auto-reply hands a chat to the team, it is assigned to the next available person in the rotation, one after another, and they get an email. Everything later about that enquiry goes into the same email thread."
        actions={
          <Button
            variant={data.enabled ? 'secondary' : 'success'}
            loading={busy === 'enabled'}
            disabled={!data.enabled && !inRotation.length}
            onClick={() => save({ enabled: !data.enabled }, data.enabled ? 'Enquiry routing switched off' : 'Enquiry routing switched on', 'enabled')}
          >
            {data.enabled ? 'Switch off' : 'Switch on'}
          </Button>
        }
      >
        <div className="flex flex-wrap items-center gap-3 text-sm">
          {data.enabled ? (
            <Badge tone="green" dot>
              On
            </Badge>
          ) : (
            <Badge tone="gray" dot>
              Off
            </Badge>
          )}
          <span className="text-slate-500">
            {available.length} of {inRotation.length} in the rotation available · email: {data.emailProvider}
            {data.updatedAt && (
              <>
                {' '}
                · last changed {relative(data.updatedAt)}
                {data.updatedByName ? ` by ${data.updatedByName}` : ''}
              </>
            )}
          </span>
        </div>
        {data.emailProvider !== 'smtp' && (
          <Alert tone="warning" className="mt-3">
            Emails are only written to the server log (EMAIL_PROVIDER is not smtp). Assignment still works, but nobody receives the emails.
          </Alert>
        )}
        {data.enabled && inRotation.length > 0 && !available.length && (
          <Alert tone="warning" className="mt-3">
            Everyone in the rotation is away. New enquiries stay unassigned and are emailed to {data.fallbackEmail}.
          </Alert>
        )}
        <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-slate-600">
          <li>
            <strong>Equal shares:</strong> each new enquiry goes to whoever got one longest ago. People marked <strong>Away</strong> are skipped until they are back.
          </li>
          <li>If the chat already has someone who is available, it stays with them (they know the person). If they are away, it goes to the next person.</li>
          <li>If the person writes again while the chat is unread, the assignee gets a follow-up in the same email thread (messages within about 2 minutes are sent together).</li>
          <li>Reassigning a chat in the inbox emails the new person. Resolving it ends the thread: if the person writes again, it is a new enquiry.</li>
          <li>Nobody available: the chat stays unassigned and the email goes to {data.fallbackEmail}.</li>
          <li>Replies are written in the WhatsApp inbox. Replying to the email does not reach the person.</li>
        </ul>
      </Card>

      <Card title="Who receives enquiries" subtitle="Super admins and admins (the people who can open the WhatsApp inbox). Each person needs an email address in Settings → Staff & roles. Everyone can mark themselves Away from the inbox.">
        <Table>
          <thead>
            <tr>
              <Th>Staff member</Th>
              <Th>In rotation</Th>
              <Th>Status</Th>
              <Th className="text-right">Open chats</Th>
              <Th className="text-right">Given · 7 days</Th>
              <Th>Last enquiry</Th>
            </tr>
          </thead>
          <tbody>
            {data.members.map((m) => (
              <tr key={m.userId}>
                <Td>
                  <span className="font-medium text-slate-900">{m.name}</span>
                  {data.enabled && m.userId === data.nextUserId && (
                    <Badge tone="blue" className="ml-2">
                      Next
                    </Badge>
                  )}
                  <span className="block text-xs text-slate-500">{m.email ?? <span className="text-amber-700">No email: add one in Settings → Staff & roles</span>}</span>
                </Td>
                <Td>
                  <label className="inline-flex cursor-pointer items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      className="size-4 accent-emerald-600"
                      checked={m.inRotation}
                      disabled={busy !== null || (!m.email && !m.inRotation)}
                      onChange={(e) => save({ members: [{ userId: m.userId, inRotation: e.target.checked }] }, e.target.checked ? `${m.name} added to the rotation` : `${m.name} removed from the rotation`, m.userId)}
                    />
                    {m.inRotation ? 'Yes' : 'No'}
                  </label>
                </Td>
                <Td>
                  {m.inRotation ? (
                    <button
                      type="button"
                      disabled={busy !== null}
                      onClick={() => save({ members: [{ userId: m.userId, available: !m.available }] }, `${m.name} marked ${m.available ? 'away' : 'available'}`, m.userId)}
                      title="Change"
                    >
                      {m.available ? (
                        <Badge tone="green" dot>
                          Available
                        </Badge>
                      ) : (
                        <Badge tone="amber" dot>
                          Away
                        </Badge>
                      )}
                    </button>
                  ) : (
                    <span className="text-xs text-slate-400">-</span>
                  )}
                </Td>
                <Td className="text-right tabular-nums">{m.openChats}</Td>
                <Td className="text-right tabular-nums">{m.assignedThisWeek}</Td>
                <Td className="text-sm text-slate-500">{m.lastAssignedAt ? relative(m.lastAssignedAt) : 'Never'}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>

      <Card title="Also copy" subtitle="These addresses get a copy of every new-enquiry email (for example a manager or a shared mailbox). They are not assigned chats. One per line, at most 10.">
        <Field label="Email addresses">
          <Textarea rows={3} value={cc} onChange={(e) => setCc(e.target.value)} placeholder="manager@alumniindia.com" />
        </Field>
        <div className="mt-3 flex justify-end">
          <Button disabled={!ccChanged} loading={busy === 'cc'} onClick={() => save({ ccEmails: ccList }, 'Copy addresses saved', 'cc')}>
            Save
          </Button>
        </div>
      </Card>
    </div>
  );
}
