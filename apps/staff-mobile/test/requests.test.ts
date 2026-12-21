import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newNumber } from '../src/lib/chats.ts';
import { isMember, nextSteps } from '../src/lib/requests.ts';

const at = (status: string, profile?: string) => nextSteps({ status, profile: profile ? { status: profile } : null } as never);

test('a request goes to the university only with a verified profile', () => {
  assert.deepEqual(at('NEW', 'DRAFT'), { steps: ['START', 'NOT_SELECTED'], blocked: true });
  assert.deepEqual(at('IN_REVIEW', 'SUBMITTED'), { steps: ['NOT_SELECTED'], blocked: true });
  assert.deepEqual(at('IN_REVIEW', 'VERIFIED'), { steps: ['SENT', 'NOT_SELECTED'], blocked: false });
});

test('after the answer of the university', () => {
  assert.deepEqual(at('SENT', 'VERIFIED').steps, ['INTERESTED', 'NOT_SELECTED']);
  assert.deepEqual(at('INTERESTED', 'VERIFIED').steps, ['CONVERT', 'NOT_SELECTED']);
  assert.deepEqual(at('NOT_SELECTED').steps, ['REOPEN']);
  for (const s of ['CONVERTED', 'WITHDRAWN']) assert.deepEqual(at(s).steps, []);
});

test('a membership that ended does not go first', () => {
  const now = Date.parse('2027-01-10T00:00:00Z');
  assert.equal(isMember({ memberUntil: '2027-01-11T00:00:00Z' }, now), true);
  assert.equal(isMember({ memberUntil: '2027-01-09T00:00:00Z' }, now), false);
  assert.equal(isMember({ memberUntil: null }, now), false);
});

test('only a whole mobile number starts a new chat', () => {
  assert.equal(newNumber('98765 43210'), '+919876543210');
  assert.equal(newNumber('+91 98765-43210'), '+919876543210');
  for (const q of ['', '98765', 'Riya', 'Riya 9876543210']) assert.equal(newNumber(q), null);
});
