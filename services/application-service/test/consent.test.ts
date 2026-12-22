import assert from 'node:assert/strict';
import test from 'node:test';
import { consentNote, consentRecord, consentTerms, waitsForAthlete } from '../src/consent.ts';

const at = new Date();
const program = { name: 'Sports scholarship', durationYears: 3, university: { name: 'Test University' }, value: { currency: 'INR', totalValue: 11_250_000 } } as any;

test('an application waits for the athlete only while it is asked for, not answered and still with our team', () => {
  const a = { status: 'SUBMITTED', confirmAskedAt: at, agencyConsentAt: null };
  assert.equal(waitsForAthlete(a), true);
  assert.equal(waitsForAthlete({ ...a, status: 'UNDER_REVIEW' }), true);
  assert.equal(waitsForAthlete({ ...a, agencyConsentAt: at }), false);
  assert.equal(waitsForAthlete({ ...a, confirmAskedAt: null }), false, 'made before this step existed');
  for (const status of ['FORWARDED_TO_UNIVERSITY', 'REJECTED', 'WITHDRAWN', 'AWARDED']) assert.equal(waitsForAthlete({ ...a, status }), false, status);
});

test('the history says who accepted the fee: the athlete, or the guardian of a minor', () => {
  const adult = consentTerms({ companyName: 'Test Co', feeBps: 600 }, { fullName: 'Test Adult', isMinor: false, guardian: null } as any, program);
  assert.equal(adult.estimatedFee, 675_000);
  assert.match(consentNote(consentRecord(adult, 'Test Adult', {})), /^Admin fee consent \(6% .*accepted by athlete/);
  const minor = consentTerms({ companyName: 'Test Co', feeBps: 600 }, { fullName: 'Test Young', isMinor: true, guardian: null } as any, program, 'Test Parent');
  assert.match(consentNote(consentRecord(minor, 'Test Young', {})), /accepted by guardian Test Parent/);
});
