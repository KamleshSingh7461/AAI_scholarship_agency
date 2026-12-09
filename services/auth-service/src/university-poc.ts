import { BadRequestException } from '@nestjs/common';
import { normalizePhone } from '@aci/contracts';

/**
 * A university's point of contact (POC) is a UNIVERSITY_REP login. ACI runs a university's account itself until it
 * has one; a POC can then sign in with a mobile number, an email address or either of the two.
 */
export interface PocContact {
  phone: string | null;
  email: string | null;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Normalises what staff typed: mobile to E.164, email trimmed and lower-cased. An empty string clears that way of
 * signing in; `undefined` keeps `current`. At least one of the two must remain.
 */
export function pocContact(input: { phone?: string | null; email?: string | null }, current: PocContact = { phone: null, email: null }): PocContact {
  let phone = current.phone;
  if (input.phone !== undefined) {
    const raw = (input.phone ?? '').trim();
    if (!raw) phone = null;
    else {
      phone = normalizePhone(raw);
      if (!phone) throw new BadRequestException({ message: 'Enter a valid mobile number', code: 'INVALID_PHONE' });
    }
  }
  let email = current.email;
  if (input.email !== undefined) {
    const raw = (input.email ?? '').trim().toLowerCase();
    if (!raw) email = null;
    else if (!EMAIL.test(raw)) throw new BadRequestException({ message: 'Enter a valid email address', code: 'INVALID_EMAIL' });
    else email = raw;
  }
  if (!phone && !email) {
    throw new BadRequestException({ message: 'Add a mobile number, an email address or both, so they can sign in', code: 'CONTACT_REQUIRED' });
  }
  return { phone, email };
}

/** How the invite tells them to sign in ("this mobile number (+91…) or this email address (…)"). */
export function loginWith(c: PocContact): string {
  const parts = [c.phone ? `your mobile number ${c.phone}` : null, c.email ? `your email address ${c.email}` : null].filter(Boolean);
  return parts.join(' or ');
}

/** Channels the invite goes out on: WhatsApp for a mobile, email for an email (SMS waits for DLT approval). */
export function inviteChannels(c: PocContact): ('WHATSAPP' | 'EMAIL')[] {
  return [...(c.phone ? (['WHATSAPP'] as const) : []), ...(c.email ? (['EMAIL'] as const) : [])];
}

export interface PocSummary {
  universityId: string;
  active: number;
  disabled: number;
  lastLoginAt: string | null;
}

/** Per university: active and disabled POCs and the latest sign-in. Universities without a row are run by ACI. */
export function summarisePocs(rows: { universityId: string | null; status: string; lastLoginAt: Date | null }[]): PocSummary[] {
  const by = new Map<string, PocSummary>();
  for (const r of rows) {
    if (!r.universityId) continue;
    const s = by.get(r.universityId) ?? { universityId: r.universityId, active: 0, disabled: 0, lastLoginAt: null };
    if (r.status === 'ACTIVE') s.active++;
    else s.disabled++;
    const at = r.lastLoginAt?.toISOString() ?? null;
    if (at && (!s.lastLoginAt || at > s.lastLoginAt)) s.lastLoginAt = at;
    by.set(r.universityId, s);
  }
  return [...by.values()];
}
