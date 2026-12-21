import { router } from 'expo-router';
import { APP } from '@/lib/app-info';
import { money } from '@/lib/catalogue';
import { statusLabel, statusTone } from '@/lib/format';
import { withCount, type Award, type AwardList } from '@/lib/scholarships';
import { useTab } from '@/lib/use-tab';
import { RecordList } from '@/ui/record-list';

const SHOWN = ['PENDING_SIGNATURE', 'ACTIVE', 'RENEWAL_DUE', 'SUSPENDED', 'COMPLETED', 'EXPIRED', 'REVOKED'];

/** Signed, and the university did not confirm it yet: for the university's own app */
const TO_CONFIRM = 'TO_CONFIRM';
/** The university reports that something is wrong */
const DISPUTED = 'DISPUTED';
const queryOf = (tab: string) => (tab === TO_CONFIRM ? { status: 'ACTIVE', confirmation: 'PENDING' } : tab === DISPUTED ? { confirmation: DISPUTED } : { status: tab === 'ALL' ? undefined : tab });

/** Everybody who was given a scholarship. */
export default function Students() {
  const [tab, setTab] = useTab<string>('ALL', [TO_CONFIRM, DISPUTED, ...SHOWN]);
  return (
    <RecordList<Award, string, AwardList>
      path="/awards"
      query={queryOf(tab)}
      search="Name, code, award number or mobile"
      choice={tab}
      onChoice={setTab}
      choices={(d) => [{ value: 'ALL', label: 'All' }, ...(APP.oneUniversity ? [{ value: TO_CONFIRM, label: 'Please confirm' }] : []), { value: DISPUTED, label: 'Problem reported' }, ...SHOWN.map((s) => ({ value: s, label: withCount(statusLabel(s), d?.statusCounts[s]) }))]}
      row={(a) => ({
        title: a.athleteName,
        lines: [[a.athleteCode, a.sport].filter(Boolean).join(' · '), `${APP.oneUniversity ? a.programName : a.universityName}, ${a.durationYears} years`, `${a.awardNo} · ${money(a.annualValue, a.currency)} a year`],
        badge: { label: statusLabel(a.status), tone: statusTone(a.status) },
        onPress: () => router.push({ pathname: '/students/[id]', params: { id: a.id } }),
      })}
      empty="No student is in this state."
    />
  );
}
