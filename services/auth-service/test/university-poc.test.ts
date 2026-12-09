// Unit tests for university points of contact (POCs). Run: npm test -w @aci/auth-service
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { inviteChannels, loginWith, pocContact, summarisePocs } from '../src/university-poc.ts';

const code = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return (e as { getResponse(): { code: string } }).getResponse().code;
  }
  return null;
};

describe('pocContact', () => {
  it('accepts a mobile, an email or both, normalised', () => {
    assert.deepEqual(pocContact({ phone: '98765 43210' }), { phone: '+919876543210', email: null });
    assert.deepEqual(pocContact({ email: '  Sports@IES.edu ' }), { phone: null, email: 'sports@ies.edu' });
    assert.deepEqual(pocContact({ phone: '+91 9876543210', email: 'a@b.in' }), { phone: '+919876543210', email: 'a@b.in' });
  });

  it('needs at least one way to sign in', () => {
    assert.equal(code(() => pocContact({})), 'CONTACT_REQUIRED');
    assert.equal(code(() => pocContact({ phone: ' ', email: '' })), 'CONTACT_REQUIRED');
  });

  it('refuses a bad mobile or email', () => {
    assert.equal(code(() => pocContact({ phone: '12345' })), 'INVALID_PHONE');
    assert.equal(code(() => pocContact({ email: 'not-an-email' })), 'INVALID_EMAIL');
  });

  it('keeps what is not sent, clears what is sent empty, and never leaves neither', () => {
    const current = { phone: '+919876543210', email: 'a@b.in' };
    assert.deepEqual(pocContact({ email: 'c@d.in' }, current), { phone: '+919876543210', email: 'c@d.in' });
    assert.deepEqual(pocContact({ phone: '' }, current), { phone: null, email: 'a@b.in' });
    assert.equal(code(() => pocContact({ phone: '' }, { phone: '+919876543210', email: null })), 'CONTACT_REQUIRED');
  });
});

describe('invite', () => {
  it('goes by WhatsApp for a mobile and by email for an email', () => {
    assert.deepEqual(inviteChannels({ phone: '+919876543210', email: null }), ['WHATSAPP']);
    assert.deepEqual(inviteChannels({ phone: null, email: 'a@b.in' }), ['EMAIL']);
    assert.deepEqual(inviteChannels({ phone: '+919876543210', email: 'a@b.in' }), ['WHATSAPP', 'EMAIL']);
  });

  it('says how to sign in', () => {
    assert.equal(loginWith({ phone: null, email: 'a@b.in' }), 'your email address a@b.in');
    assert.equal(loginWith({ phone: '+919876543210', email: 'a@b.in' }), 'your mobile number +919876543210 or your email address a@b.in');
  });
});

describe('summarisePocs', () => {
  it('counts active and disabled POCs per university with the latest sign-in', () => {
    const s = summarisePocs([
      { universityId: 'u1', status: 'ACTIVE', lastLoginAt: new Date('2026-12-01T10:00:00Z') },
      { universityId: 'u1', status: 'DISABLED', lastLoginAt: new Date('2026-12-05T10:00:00Z') },
      { universityId: 'u1', status: 'ACTIVE', lastLoginAt: null },
      { universityId: 'u2', status: 'DISABLED', lastLoginAt: null },
      { universityId: null, status: 'ACTIVE', lastLoginAt: null },
    ]);
    assert.deepEqual(s, [
      { universityId: 'u1', active: 2, disabled: 1, lastLoginAt: '2026-12-05T10:00:00.000Z' },
      { universityId: 'u2', active: 0, disabled: 1, lastLoginAt: null },
    ]);
  });
});
