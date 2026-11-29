import * as WebBrowser from 'expo-web-browser';
import { Alert, Linking } from 'react-native';
import { COMPANY } from './company';
import { PUBLIC_SITE_URL } from './config';

/** Legal pages stay on the website so there is one version of each; the app opens them in its in-app browser. */
export const LEGAL_PAGES = [
  { title: 'Privacy policy', path: '/privacy' },
  { title: 'Terms of use', path: '/terms' },
  { title: 'Refund and cancellation policy', path: '/refund-policy' },
  { title: 'Pricing', path: '/pricing' },
];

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

/**
 * Account deletion request (app stores require an in-app way to start it). There is no self-service delete in the API
 * yet, and signed agreements and GST invoices must be kept by law, so this opens a pre-filled email to support.
 */
export function requestAccountDeletion(who?: { phone?: string | null; athleteCode?: string | null }) {
  Alert.alert(
    'Delete your account?',
    'We will delete your profile and documents and close your account. Signed agreements and tax invoices are kept for as long as the law requires. If you have an active scholarship, please talk to us first.\n\nThis opens an email to our support team, who will confirm by email.',
    [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Write to support',
        style: 'destructive',
        onPress: () =>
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
          ),
      },
    ],
  );
}
