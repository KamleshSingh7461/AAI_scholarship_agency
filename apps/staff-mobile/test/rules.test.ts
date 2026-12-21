import assert from 'node:assert/strict';
import { test } from 'node:test';
import { areasFor, mayUseApp, pushPath, shouldLock } from '../src/lib/rules.ts';

const as = (...roles: string[]) => ({ role: roles[0], roles }) as never;
const keys = (...roles: string[]) => areasFor(as(...roles)).map((a) => a.key);

test('each role sees only its own areas', () => {
  assert.deepEqual(keys('SUPPORT'), ['chats']);
  assert.deepEqual(keys('REVIEWER'), ['ids']);
  assert.deepEqual(keys('CATALOGUE_EDITOR'), ['catalogue']);
  assert.deepEqual(keys('FINANCE'), ['approvals']);
  assert.deepEqual(keys('SUPPORT', 'REVIEWER'), ['chats', 'ids']);
  assert.deepEqual(keys('ADMIN'), ['chats', 'ids', 'catalogue', 'approvals', 'phones', 'staff']);
});

test('only our own team may use the app', () => {
  for (const r of ['UNIVERSITY_REP', 'EMPLOYEE', 'ATHLETE']) assert.equal(mayUseApp(as(r)), false);
  for (const r of ['SUPER_ADMIN', 'ADMIN', 'FINANCE', 'REVIEWER', 'SUPPORT', 'CATALOGUE_EDITOR']) assert.equal(mayUseApp(as(r)), true);
  assert.equal(mayUseApp(null), false);
});

test('the app locks after two minutes away', () => {
  assert.equal(shouldLock(1000, 1000 + 119_999), false);
  assert.equal(shouldLock(1000, 1000 + 120_000), true);
  assert.equal(shouldLock(1000, 999), true);
});

test('a push message can only open known screens', () => {
  assert.equal(pushPath('/phones'), '/phones');
  assert.equal(pushPath('/approvals'), '/approvals');
  assert.equal(pushPath('https://example.com'), '/');
  assert.equal(pushPath(undefined), '/');
});
