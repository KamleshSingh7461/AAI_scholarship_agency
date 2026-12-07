import { DesktopRedirect } from '@/components/desktop-redirect';

/** Phones/tablets: the app's Universities tab. Desktop: the public website's list. */
export default function UniversitiesPage() {
  return <DesktopRedirect to="/universities" site />;
}
