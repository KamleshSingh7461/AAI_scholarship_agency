import assert from 'node:assert/strict';
import { test } from 'node:test';
import { reviewCodeFor } from '../src/review-login.ts';

const c = { reviewPhone: '+447700900123', reviewUniversityPhone: '+447700900456', env: { AUTH_REVIEW_CODE: '111111', AUTH_REVIEW_UNIVERSITY_CODE: '222222' } };
const rep = { role: 'UNIVERSITY_REP', status: 'ACTIVE' };

test('each review number gets its own code, in its own app only', () => {
  assert.equal(reviewCodeFor(c, 'student', c.reviewPhone, null), '111111');
  assert.equal(reviewCodeFor(c, 'staff', c.reviewUniversityPhone, rep), '222222');
  assert.equal(reviewCodeFor(c, 'staff', c.reviewPhone, rep), null);
  assert.equal(reviewCodeFor(c, 'student', c.reviewUniversityPhone, rep), null);
});

test('never for a staff account, a disabled login or an unknown number', () => {
  for (const role of ['SUPER_ADMIN', 'ADMIN', 'REVIEWER', 'SUPPORT', 'CATALOGUE_EDITOR', 'FINANCE', 'EMPLOYEE', 'ATHLETE']) assert.equal(reviewCodeFor(c, 'staff', c.reviewUniversityPhone, { role, status: 'ACTIVE' }), null, role);
  assert.equal(reviewCodeFor(c, 'staff', c.reviewUniversityPhone, { ...rep, status: 'DISABLED' }), null);
  assert.equal(reviewCodeFor(c, 'staff', c.reviewUniversityPhone, null), null);
  assert.equal(reviewCodeFor(c, 'staff', '+919999900001', rep), null);
});

test('nobody when it is not set', () => {
  const off = { reviewPhone: null, reviewUniversityPhone: null, env: {} };
  assert.equal(reviewCodeFor(off, 'staff', null, rep), null);
  assert.equal(reviewCodeFor(off, 'student', '+447700900123', null), null);
});
