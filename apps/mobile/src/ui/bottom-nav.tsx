import { router, useSegments } from 'expo-router';
import { Dock, DOCK_HREF } from './dock';

/** Screens that are a focused flow (log in, apply, sign, pay) keep the whole screen; everything else shows the dock. */
const HIDDEN = new Set(['login', 'apply', 'payment', 'agreements', 'welcome', 'start']);

/** Which dock section a pushed screen belongs to, so the dock shows where you are. The profile has no section: it is the avatar. */
const OWNER: Record<string, string> = {
  programme: 'scholarships',
  university: 'scholarships',
  'apply-university': 'scholarships',
  application: 'me',
  payments: 'me',
  receipt: 'me',
  renewals: 'me',
  membership: 'member',
  profile: 'profile',
  rewards: 'member',
};

/**
 * The dock again, under pushed screens (a scholarship, a university, the profile…), so the main sections are one tap
 * away everywhere. Inside the tabs the tab bar itself is the dock, so this renders nothing there.
 */
export function BottomNav() {
  const segments = useSegments() as string[];
  const first = segments[0];
  if (!first || first === '(tabs)' || HIDDEN.has(first)) return null;
  return <Dock active={OWNER[first]} onPress={(key) => router.dismissTo(DOCK_HREF[key])} />;
}
