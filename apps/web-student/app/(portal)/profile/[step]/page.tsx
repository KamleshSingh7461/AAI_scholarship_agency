import { DesktopRedirect } from '@/components/desktop-redirect';

/** Phones/tablets: the app's profile step screens (personal, academic, sports, references, documents). Desktop: the onboarding form. */
export default function ProfileStepPage() {
  return <DesktopRedirect to="/onboarding" />;
}
