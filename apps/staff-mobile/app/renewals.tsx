import { router } from 'expo-router';
import { useState } from 'react';
import { can } from '@aci/contracts';
import { useAuth } from '@/auth/auth-context';
import { day } from '@/lib/athletes';
import { APP } from '@/lib/app-info';
import { statusLabel, statusTone } from '@/lib/format';
import { dueText, withCount, type Renewal, type RenewalList } from '@/lib/scholarships';
import { RecordList } from '@/ui/record-list';
import { RemindButton } from '@/ui/remind-button';

const SHOWN = ['OVERDUE', 'DUE', 'SUSPENDED', 'RENEWED', 'UPCOMING'];

/** Each student registers and signs again every year. The soonest is first. */
export default function Renewals() {
  const { user } = useAuth();
  const [tab, setTab] = useState('ALL');
  return (
    <RecordList<Renewal, string, RenewalList>
      path="/renewals"
      query={{ status: tab === 'ALL' ? undefined : tab }}
      search="Name or award number"
      choice={tab}
      onChoice={setTab}
      choices={(d) => [{ value: 'ALL', label: 'All now' }, ...SHOWN.map((s) => ({ value: s, label: withCount(statusLabel(s), d?.summary[s]) }))]}
      note={(d) => `A scholarship is suspended when it is not renewed ${d.policy.graceDays} days after the due date.`}
      row={(y, reload) => {
        const open = ['DUE', 'OVERDUE', 'SUSPENDED'].includes(y.status);
        const left = [!y.registrationSubmittedAt && 'registration', !y.scholarshipSignedAt && 'scholarship agreement', !y.agencySignedAt && 'representation agreement'].filter(Boolean);
        return {
          title: y.award.athleteName,
          lines: [
            `${APP.oneUniversity ? '' : `${y.award.universityName} · `}Year ${y.yearNumber}, ${y.academicYear}`,
            y.renewedAt ? `Renewed ${day(y.renewedAt)}` : `${day(y.dueDate)}, ${dueText(y.daysUntilDue)}`,
            open && left.length > 0 && `Still open: ${left.join(', ')}`,
          ],
          badge: { label: statusLabel(y.status), tone: statusTone(y.status) },
          onPress: () => router.push({ pathname: '/students/[id]', params: { id: y.award.id } }),
          footer: open && can(user, 'awards.remind') ? <RemindButton path={`/awards/${y.award.id}/remind`} name={y.award.athleteName} onDone={reload} /> : null,
        };
      }}
      empty="No renewal is open."
    />
  );
}
