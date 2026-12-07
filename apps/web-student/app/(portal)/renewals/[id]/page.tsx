import { DesktopRedirect } from '@/components/desktop-redirect';

/** Phones/tablets: the app's renewal screen. Desktop: renewals are handled on the renewals page. */
export default function RenewalPage() {
  return <DesktopRedirect to="/renewals" />;
}
