'use client';
import { useEffect } from 'react';
import { useAuth } from '@aci/web-shared/auth';

/** Name of the "signed in" marker the public website reads to show "My dashboard" instead of "Log in". */
export const SIGNED_IN_COOKIE = 'aci_signed_in';

/**
 * Keeps a harmless marker cookie in step with the athlete session, shared with the public website (the parent
 * domain). It carries no token or personal data — only "athlete" — so the website header can link straight to the
 * dashboard. The real session stays in the athlete portal's httpOnly cookie.
 */
export function SessionHint() {
  const { status } = useAuth();
  useEffect(() => {
    if (status === 'loading') return;
    let domain = '';
    try {
      const site = new URL(process.env.NEXT_PUBLIC_PUBLIC_SITE_URL ?? '').hostname;
      if (site && location.hostname !== site && location.hostname.endsWith(`.${site}`)) domain = `; Domain=${site}`;
    } catch {
      /* no public site configured: host-only cookie */
    }
    const secure = location.protocol === 'https:' ? '; Secure' : '';
    document.cookie =
      status === 'authenticated'
        ? `${SIGNED_IN_COOKIE}=athlete; Path=/; Max-Age=${30 * 86400}; SameSite=Lax${domain}${secure}`
        : `${SIGNED_IN_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax${domain}${secure}`;
  }, [status]);
  return null;
}
