import { router } from 'expo-router';
import { ago, statusLabel, statusTone } from '@/lib/format';
import { withCount, type Application, type ApplicationList } from '@/lib/scholarships';
import { useTab } from '@/lib/use-tab';
import { RecordList } from '@/ui/record-list';

const SHOWN = ['SUBMITTED', 'UNDER_REVIEW', 'FORWARDED_TO_UNIVERSITY', 'AGREEMENTS_PENDING', 'AWARDED', 'REJECTED', 'UNIVERSITY_REJECTED', 'WITHDRAWN', 'EXPIRED', 'PAYMENT_PENDING'];

/** Scholarship applications, the last changed first. */
export default function Applications() {
  const [tab, setTab] = useTab<string>('SUBMITTED', ['CONFIRM', ...SHOWN]);
  return (
    <RecordList<Application, string, ApplicationList>
      path="/applications"
      query={{ status: ['ALL', 'CONFIRM'].includes(tab) ? undefined : tab, approval: tab === 'CONFIRM' ? 'waiting' : undefined }}
      search="Name, code, number or mobile"
      choice={tab}
      onChoice={setTab}
      choices={(d) => [
        ...SHOWN.slice(0, 3).map((s) => ({ value: s, label: withCount(statusLabel(s), d?.statusCounts[s]) })),
        { value: 'CONFIRM', label: withCount('Approval to confirm', d?.awaitingApproval) },
        ...SHOWN.slice(3).map((s) => ({ value: s, label: withCount(statusLabel(s), d?.statusCounts[s]) })),
        { value: 'ALL', label: 'All' },
      ]}
      row={(a) => ({
        title: a.athleteName,
        lines: [
          [a.athleteCode, a.sport, a.isMinor && 'under 18'].filter(Boolean).join(' · '),
          `${a.universityName}, ${a.programName}`,
          `${a.applicationNo} · changed ${ago(a.updatedAt)}`,
          a.approvalRecordedAt && 'The approval waits for a second person',
        ],
        badge: { label: statusLabel(a.status), tone: statusTone(a.status) },
        onPress: () => router.push({ pathname: '/applications/[id]', params: { id: a.id } }),
      })}
      empty="No application is in this state."
    />
  );
}
