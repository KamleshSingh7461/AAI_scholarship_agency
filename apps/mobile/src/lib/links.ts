import * as WebBrowser from 'expo-web-browser';
import { Alert, Linking } from 'react-native';
import { api, ApiError } from './api';
import { COMPANY } from './company';
import { PUBLIC_SITE_URL } from './config';

/** Legal pages stay on the website so there is one version of each; the app opens them in its in-app browser. */
export const LEGAL_PAGES = [
  { title: 'Privacy policy', path: '/privacy' },
  { title: 'Terms of use', path: '/terms' },
  { title: 'Refund and cancellation policy', path: '/refund-policy' },
  { title: 'Pricing', path: '/pricing' },
  { title: 'Shipping and delivery policy', path: '/shipping-policy' },
];

/** The website's guides for athletes and parents (apps/web-public/lib/guides.tsx); the app opens them in its in-app browser. */
export const GUIDES = [
  { slug: 'how-to-get-a-sports-scholarship-in-india', title: 'How to get a sports scholarship in India: a step-by-step guide' },
  { slug: 'sports-quota-admission-india', title: 'Sports quota admission in India, explained' },
  { slug: 'sports-scholarship-documents-checklist', title: 'Documents you need for a sports scholarship: the complete checklist' },
  { slug: 'sports-certificates-levels-explained', title: 'Sports certificates explained: district, state, national and international' },
  { slug: 'build-a-winning-athlete-profile', title: 'How to build an athlete profile that gets you selected' },
  { slug: 'lpu-sports-scholarship', title: 'LPU sports scholarship: programmes, benefits and how to apply' },
  { slug: 'parents-guide-to-sports-scholarships', title: 'A parent’s guide to sports scholarships in India' },
];
export const openGuide = (slug: string) => openSite(`/guides/${slug}`);

export const openSite = (path: string) => WebBrowser.openBrowserAsync(`${PUBLIC_SITE_URL}${path}`);

const tryOpen = async (url: string, fallback: string) => {
  try {
    await Linking.openURL(url);
  } catch {
    Alert.alert('Could not open', fallback);
  }
};

export const callSupport = () => tryOpen(`tel:${COMPANY.phone.replace(/\s/g, '')}`, `Call us on ${COMPANY.phone}.`);

export const emailSupport = (subject = '', body = '') =>
  tryOpen(`mailto:${COMPANY.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`, `Write to us at ${COMPANY.email}.`);

export const whatsappSupport = () => tryOpen(`https://wa.me/${COMPANY.whatsapp.replace(/\D/g, '')}`, `Message us on WhatsApp at ${COMPANY.whatsapp}.`);

/** Pre-filled email to support: the route for visitors who are not logged in, and the fallback if the app is offline. */
function emailDeletionRequest(who?: { phone?: string | null; athleteCode?: string | null }) {
  void emailSupport(
    'Account deletion request',
    [
      'Please delete my Alumni Connect India account.',
      '',
      who?.phone ? `Registered mobile: ${who.phone}` : 'Registered mobile: ',
      who?.athleteCode ? `Athlete ID: ${who.athleteCode}` : '',
      '',
      'I understand that signed agreements and tax invoices are kept as required by law.',
    ]
      .filter((l, i, a) => l !== '' || a[i - 1] !== '')
      .join('\n'),
  );
}

/**
 * Account deletion request, started in the app (App Store 5.1.1(v), Google Play). Logged-in athletes send it straight
 * to our team (POST /auth/me/deletion-request), who confirm on the registered number and delete within 30 days, as the
 * website's /delete-account page explains. Signed agreements and GST invoices are kept as the law requires.
 */
export function requestAccountDeletion(who?: { phone?: string | null; athleteCode?: string | null; signedIn?: boolean }) {
  Alert.alert(
    'Delete your account?',
    'We will delete your profile and documents and close your account. Signed agreements and tax invoices are kept for as long as the law requires. If you have an active scholarship, please talk to us first.' +
      (who?.signedIn
        ? '\n\nOur team will confirm on your registered mobile number and complete the deletion within 30 days.'
        : '\n\nThis opens an email to our support team, who will confirm with you.'),
    [
      { text: 'Cancel', style: 'cancel' },
      {
        text: who?.signedIn ? 'Request deletion' : 'Write to support',
        style: 'destructive',
        onPress: () => {
          if (!who?.signedIn) return emailDeletionRequest(who);
          api<{ message: string }>('/auth/me/deletion-request', { method: 'POST', body: {} })
            .then((r) => Alert.alert('Request sent', r.message))
            .catch((err: unknown) => {
              if (err instanceof ApiError && err.status !== 0 && err.status < 500) return Alert.alert('Account deletion', err.message);
              Alert.alert('Could not send the request', 'Check your connection and try again, or email our support team instead.', [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Email support', onPress: () => emailDeletionRequest(who) },
              ]);
            });
        },
      },
    ],
  );
}
