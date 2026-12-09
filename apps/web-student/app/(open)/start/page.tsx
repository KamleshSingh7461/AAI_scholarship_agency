import { DesktopRedirect } from '@/components/desktop-redirect';

/** Phones and tablets: the app's 3-tap quiz. Desktops: the public website's quiz. */
export default function StartPage() {
  return <DesktopRedirect to="/start" site />;
}
