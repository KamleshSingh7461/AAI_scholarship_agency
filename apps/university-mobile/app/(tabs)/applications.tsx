import { router } from 'expo-router';
import { ago } from '@/lib/format';
import { withCount, type ApplicationList } from '@/lib/scholarships';
import { APPLICATION_TABS, STAGE, stageKey, tabCount, tabQuery } from '@/lib/stages';
import type { UniversityApplication } from '@/lib/types-university';
import { useTab } from '@/lib/use-tab';
import { RecordList } from '@/ui/record-list';

/** Athletes our team has checked and sent to this university. */
export default function Applications() {
  const [tab, setTab] = useTab(APPLICATION_TABS[0], APPLICATION_TABS);
  return (
    <RecordList<UniversityApplication, string, Omit<ApplicationList, 'items'> & { items: UniversityApplication[] }>
      path="/applications"
      query={tabQuery(tab)}
      search="Name, athlete ID or number"
      choice={tab}
      onChoice={setTab}
      choices={(d) => APPLICATION_TABS.map((t) => ({ value: t, label: withCount(STAGE[t].label, d && tabCount(t, d.statusCounts, d.awaitingApproval)) }))}
      row={(a) => ({
        title: a.athleteName,
        lines: [
          [a.athleteCode, a.sport, a.isMinor && 'under 18'].filter(Boolean).join(' · '),
          [a.programName, a.preferredCourse].filter(Boolean).join(' · '),
          `${a.applicationNo}${a.forwardedAt ? ` · sent to you ${ago(a.forwardedAt)}` : ''}`,
          a.approvalReturnedAt && !a.approvalRecordedAt && 'Your approval was sent back: please look again',
        ],
        badge: STAGE[stageKey(a)] ?? { label: a.status },
        onPress: () => router.push({ pathname: '/applications/[id]', params: { id: a.id } }),
      })}
      empty={tab === APPLICATION_TABS[0] ? 'No athlete waits for your decision.' : 'No application is in this state.'}
    />
  );
}
