import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { can } from '@aci/contracts';
import { useAuth } from '@/auth/auth-context';
import { money, stateOf, type Scholarship } from '@/lib/catalogue';
import type { Page } from '@/lib/types';
import { Button } from '@/ui/components';
import { RecordList } from '@/ui/record-list';
import { colors, space } from '@/ui/theme';

const TABS = [
  { value: 'ALL', label: 'All' },
  { value: 'PUBLISHED', label: 'On the website' },
  { value: 'DRAFT', label: 'Drafts' },
  { value: 'CLOSED', label: 'Closed' },
];

/** What this university offers athletes. Alumni Connect India checks each one before it is published. */
export default function Scholarships() {
  const { user } = useAuth();
  const [tab, setTab] = useState('ALL');
  return (
    <View style={{ flex: 1, backgroundColor: colors.paper }}>
      {can(user, 'catalogue.propose') ? (
        <View style={{ paddingHorizontal: space.lg, paddingTop: space.lg, width: '100%', maxWidth: 640, alignSelf: 'center' }}>
          <Button title="New scholarship" icon="add" onPress={() => router.push('/catalogue/scholarship/edit')} />
        </View>
      ) : null}
      <RecordList<Scholarship, string, Page<Scholarship>>
        path="/programs"
        query={{ status: tab === 'ALL' ? undefined : tab }}
        search="Name or code"
        choice={tab}
        onChoice={setTab}
        choices={() => TABS}
        row={(p) => {
          const s = stateOf(p);
          return {
            title: p.name,
            lines: [
              `${p.durationYears} years, from ${p.academicYear}${p.value ? ` · ${money(p.value.annualValue, p.currency)} a year` : ''}`,
              `${p.seatsTotal - p.seatsAwarded - p.seatsReserved} of ${p.seatsTotal} seats left`,
              p.courses.length ? p.courses.join(', ') : 'All courses',
            ],
            badge: s.label === 'Public' ? { label: 'On the website', tone: s.tone } : s,
            onPress: () => router.push({ pathname: '/catalogue/scholarship/[id]', params: { id: p.id } }),
          };
        }}
        empty="There is no scholarship here yet."
      />
    </View>
  );
}
