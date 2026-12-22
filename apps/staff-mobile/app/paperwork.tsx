import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { can } from '@aci/contracts';
import { useAuth } from '@/auth/auth-context';
import { APP } from '@/lib/app-info';
import { day } from '@/lib/athletes';
import { statusLabel, statusTone } from '@/lib/format';
import { AGREEMENT, mayRemindEnvelope, withCount, type Envelope, type EnvelopeList } from '@/lib/scholarships';
import { Button } from '@/ui/components';
import { Chips } from '@/ui/chips';
import { RecordList } from '@/ui/record-list';
import { RemindButton } from '@/ui/remind-button';
import { colors, space } from '@/ui/theme';

const SHOWN = ['SENT', 'VIEWED', 'SIGNED', 'DECLINED', 'EXPIRED', 'VOIDED'];

/** Agreements sent for signature: who has signed, and a reminder for who has not. */
export default function Paperwork() {
  const { user } = useAuth();
  const [tab, setTab] = useState('ALL');
  const [kind, setKind] = useState('ALL');
  return (
    <View style={{ flex: 1, backgroundColor: colors.paper }}>
      <View style={{ paddingHorizontal: space.lg, paddingTop: space.md, width: '100%', maxWidth: 640, alignSelf: 'center' }}>
        <Chips value={kind} onChange={setKind} options={[{ value: 'ALL', label: 'All agreements' }, { value: 'SCHOLARSHIP_AWARD', label: 'Scholarship' }, { value: 'AGENCY', label: 'Representation' }, { value: 'SCHOLARSHIP_RENEWAL', label: 'Scholarship renewal' }, { value: 'AGENCY_RENEWAL', label: 'Representation renewal' }].filter((o) => !APP.oneUniversity || !o.value.startsWith('AGENCY'))} />
      </View>
      <RecordList<Envelope, string, EnvelopeList>
        path="/esign/envelopes"
        query={{ status: tab === 'ALL' ? undefined : tab, agreementType: kind === 'ALL' ? undefined : kind }}
        search="Name, email or title"
        choice={tab}
        onChoice={setTab}
        choices={(d) => [{ value: 'ALL', label: 'All' }, ...SHOWN.map((s) => ({ value: s, label: withCount(statusLabel(s), d?.statusCounts[s]) }))]}
        row={(e, reload) => {
          const name = AGREEMENT[e.agreementType] ?? e.title;
          return {
            title: e.signerName,
            lines: [
              name,
              e.signedAt ? `Signed ${day(e.signedAt)}` : e.sentAt ? `Sent ${day(e.sentAt)}` : `Made ${day(e.createdAt)}`,
              mayRemindEnvelope(e.status) && `Can be signed until ${day(e.expiresAt)}${e.remindersSent ? ` · reminded ${e.remindersSent === 1 ? 'once' : `${e.remindersSent} times`}` : ''}`,
              e.declineReason ?? e.voidReason,
            ],
            badge: { label: statusLabel(e.status), tone: statusTone(e.status) },
            footer: (
              <>
                {e.signedDocumentId ? <Button title="Open the signed agreement" icon="document-text-outline" variant="secondary" style={{ marginTop: space.md }} onPress={() => router.push({ pathname: '/file', params: { doc: e.signedDocumentId!, title: name } })} /> : null}
                {mayRemindEnvelope(e.status) && can(user, 'agreements.remind') ? <RemindButton path={`/esign/envelopes/${e.id}/remind`} name={e.signerName} last={e.lastReminderAt} onDone={reload} /> : null}
              </>
            ),
          };
        }}
        empty="No agreement is in this state."
      />
    </View>
  );
}
