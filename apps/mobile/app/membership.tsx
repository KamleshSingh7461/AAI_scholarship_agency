import { Stack } from 'expo-router';
import { MembershipBody } from '@/membership/membership-body';

/** Athlete membership (also the first tab of the Member section in the dock). */
export default function MembershipScreen() {
  return (
    <>
      <Stack.Screen options={{ title: 'Membership' }} />
      <MembershipBody />
    </>
  );
}
