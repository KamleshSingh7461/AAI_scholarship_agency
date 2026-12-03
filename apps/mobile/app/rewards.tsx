import { Stack } from 'expo-router';
import { RewardsBody } from '@/membership/rewards-body';

/** Rewards & coupons (also the second tab of the Member section in the dock). */
export default function RewardsScreen() {
  return (
    <>
      <Stack.Screen options={{ title: 'Rewards & coupons' }} />
      <RewardsBody />
    </>
  );
}
