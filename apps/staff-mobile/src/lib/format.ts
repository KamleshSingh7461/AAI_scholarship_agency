import type { Phone } from './types';

export type Tone = 'gray' | 'green' | 'amber' | 'red' | 'blue' | 'violet';

/** Role names as in the web portal. */
const LABEL: Record<string, [string, Tone]> = {
  SUPER_ADMIN: ['Super admin', 'red'],
  ADMIN: ['Admin', 'violet'],
  REVIEWER: ['Verifier', 'blue'],
  FINANCE: ['Finance', 'blue'],
  SUPPORT: ['Support agent', 'blue'],
  CATALOGUE_EDITOR: ['Catalogue editor', 'blue'],
  UNIVERSITY_REP: ['University rep', 'gray'],
  EMPLOYEE: ['Employee', 'gray'],
  ACTIVE: ['Active', 'green'],
  DISABLED: ['Disabled', 'red'],
};
export const statusLabel = (s: string | null | undefined) => (s ? (LABEL[s]?.[0] ?? s.replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase())) : '—');
export const statusTone = (s: string | null | undefined): Tone => (s && LABEL[s]?.[1]) || 'gray';

export function ago(d: string): string {
  const min = Math.floor((Date.now() - new Date(d).getTime()) / 60_000);
  if (min < 2) return 'just now';
  if (min < 60) return `${min} minutes ago`;
  const h = Math.floor(min / 60);
  if (h < 24) return h === 1 ? '1 hour ago' : `${h} hours ago`;
  const days = Math.floor(h / 24);
  return days === 1 ? 'yesterday' : `${days} days ago`;
}

export const phoneLine = (p: Phone) => `${{ ANDROID: 'Android', IOS: 'iPhone' }[p.platform] ?? 'Browser'}${p.osVersion ? ` ${p.osVersion}` : ''} · used ${ago(p.lastSeenAt)}`;
