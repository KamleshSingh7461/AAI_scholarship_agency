'use client';
/**
 * Meta Pixel (Facebook / Instagram ads measurement), public website only — never the athlete portal.
 *
 * Follows the same rules as our first-party tracking (packages/web-shared/src/tracking.tsx): it does not load when the
 * browser sends Do Not Track / Global Privacy Control or the visitor opted out on the privacy page. Only page views are
 * sent (automatic click events are off); no names, phone numbers or form data. Described in the privacy policy, section 4 — change both together.
 *
 * Loads in production builds only, so local development does not send test page views to the live pixel
 * (set NEXT_PUBLIC_META_PIXEL_DEBUG=1 to load it locally on purpose).
 */
import { useEffect } from 'react';
import { trackingDisabled } from '@aci/web-shared/tracking';

/** Pixel id (public by design: it appears in the page). Override with NEXT_PUBLIC_META_PIXEL_ID, or set it to "off". */
const PIXEL_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID ?? '3103711829961273';
const ENABLED = PIXEL_ID !== 'off' && (process.env.NODE_ENV === 'production' || process.env.NEXT_PUBLIC_META_PIXEL_DEBUG === '1');

type Fbq = ((...args: unknown[]) => void) & { callMethod?: (...a: unknown[]) => void; queue: unknown[]; push: Fbq; loaded: boolean; version: string };
declare global {
  interface Window {
    fbq?: Fbq;
    _fbq?: Fbq;
  }
}

/** Meta's base snippet, unchanged in behaviour: queues calls until fbevents.js has loaded. */
function loadPixel() {
  if (window.fbq) return;
  const n = function (...args: unknown[]) {
    if (n.callMethod) n.callMethod(...args);
    else n.queue.push(args);
  } as Fbq;
  n.push = n;
  n.loaded = true;
  n.version = '2.0';
  n.queue = [];
  window.fbq = n;
  if (!window._fbq) window._fbq = n;
  const s = document.createElement('script');
  s.async = true;
  s.src = 'https://connect.facebook.net/en_US/fbevents.js';
  document.head.appendChild(s);
  // Page views only: no automatic button-click and page-metadata events (what the privacy policy describes).
  window.fbq('set', 'autoConfig', false, PIXEL_ID);
  window.fbq('init', PIXEL_ID);
  // The first page view. Later client-side route changes are counted by the pixel itself (it watches history.pushState
  // and ignores a second hand-sent PageView on the same page load).
  window.fbq('track', 'PageView');
}

export function MetaPixel() {
  useEffect(() => {
    if (ENABLED && !trackingDisabled()) loadPixel();
  }, []);

  return null;
}

/** Privacy-page toggle. Opting out stops the pixel at once and deletes Meta's first-party cookies (_fbp, _fbc). */
export function setMetaPixelOptOut(optOut: boolean) {
  window.fbq?.('consent', optOut ? 'revoke' : 'grant');
  if (!optOut) return;
  const parts = location.hostname.split('.');
  const domains = ['', ...parts.slice(0, -1).map((_, i) => parts.slice(i).join('.'))].filter((d) => d.includes('.') || d === '');
  for (const name of ['_fbp', '_fbc']) {
    for (const d of domains) document.cookie = `${name}=; Path=/; Max-Age=0${d ? `; Domain=${d}` : ''}`;
  }
}
