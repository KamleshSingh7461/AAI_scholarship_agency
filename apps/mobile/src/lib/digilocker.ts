import * as WebBrowser from 'expo-web-browser';
import { ATHLETE_PORTAL_URL } from '@/lib/config';

/**
 * DigiLocker returns to the website, so in the installed app verification happens there and counts here at once.
 * The web portal replaces this module with one that goes to DigiLocker directly.
 */
export const DIGILOCKER_HERE: boolean = false;

export async function openDigiLocker(_url: string): Promise<void> {
  await WebBrowser.openBrowserAsync(`${ATHLETE_PORTAL_URL.replace(/\/$/, '')}/profile`);
}
