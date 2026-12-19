import assert from 'node:assert/strict';
import { test } from 'node:test';
import { freeLimitReached } from '../src/free-limits.ts';

const L = { nonMemberUniversities: 2, nonMemberOpenApplications: 3 };
const r = (universityId: string, status = 'NEW') => ({ universityId, status });

test('two universities are free, the third needs a membership', () => {
  assert.equal(freeLimitReached(L, [], [], 'a'), null);
  assert.equal(freeLimitReached(L, [], [r('a')], 'b'), null);
  assert.deepEqual(freeLimitReached(L, [], [r('a'), r('b')], 'c'), { limit: 'universities', max: 2 });
});

test('applications and requests share the allowance', () => {
  assert.deepEqual(freeLimitReached(L, [r('a', 'SUBMITTED')], [r('b')], 'c'), { limit: 'universities', max: 2 });
});

test('withdrawn and closed ones free the place again', () => {
  assert.equal(freeLimitReached(L, [r('a', 'WITHDRAWN')], [r('b', 'NOT_SELECTED'), r('d')], 'c'), null);
});

test('an award keeps its university but is no longer open', () => {
  assert.deepEqual(freeLimitReached(L, [r('a', 'AWARDED')], [r('b')], 'c'), { limit: 'universities', max: 2 });
  assert.equal(freeLimitReached({ nonMemberUniversities: null, nonMemberOpenApplications: 1 }, [r('a', 'AWARDED')], [], 'b'), null);
});

test('a request is not counted twice with an application at the same university', () => {
  const one = { nonMemberUniversities: null, nonMemberOpenApplications: 2 };
  assert.equal(freeLimitReached(one, [r('a', 'SUBMITTED')], [r('a')], 'b'), null);
  assert.equal(freeLimitReached({ ...one, nonMemberOpenApplications: 1 }, [], [r('a')], 'a'), null);
});

test('no limits set means no limit', () => {
  assert.equal(freeLimitReached({ nonMemberUniversities: null, nonMemberOpenApplications: null }, [], [r('a'), r('b'), r('c')], 'd'), null);
});
