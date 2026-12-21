import { router } from 'expo-router';
import type { About } from './reminders';

/** A new reminder about the thing on screen. */
export const remindAbout = (about: About, aboutId: string, label: string | null) => router.push({ pathname: '/reminders/edit', params: { about, aboutId, label: (label ?? '').slice(0, 120) } });
