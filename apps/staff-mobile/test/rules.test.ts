import assert from 'node:assert/strict';
import { test } from 'node:test';
import { areasFor, mayUseApp, pushPath, shouldLock, tabsFor } from '../src/lib/rules.ts';

const as = (...roles: string[]) => ({ role: roles[0], roles }) as never;
const keys = (...roles: string[]) => areasFor(as(...roles)).map((a) => a.key);

test('each role sees only its own areas', () => {
  assert.deepEqual(keys('SUPPORT'), ['chats', 'athletes']);
  assert.deepEqual(keys('REVIEWER'), ['athletes', 'requests', 'ids', 'applications', 'students', 'paperwork', 'renewals', 'catalogue']);
  assert.deepEqual(keys('CATALOGUE_EDITOR'), ['catalogue']);
  assert.deepEqual(keys('FINANCE'), ['athletes', 'applications', 'students', 'paperwork', 'renewals', 'catalogue', 'approvals']);
  assert.deepEqual(keys('SUPPORT', 'REVIEWER'), ['chats', 'athletes', 'requests', 'ids', 'applications', 'students', 'paperwork', 'renewals', 'catalogue']);
  assert.deepEqual(keys('ADMIN'), ['chats', 'athletes', 'requests', 'ids', 'applications', 'students', 'paperwork', 'renewals', 'catalogue', 'approvals', 'phones', 'staff']);
});

test('the parts used all day are tabs', () => {
  assert.deepEqual(tabsFor(as('SUPPORT', 'REVIEWER')), ['/chats', '/checks']);
  assert.deepEqual(tabsFor(as('REVIEWER', 'SUPPORT')), ['/chats', '/checks']);
  assert.deepEqual(tabsFor(as('SUPPORT')), ['/chats', '/athletes']);
  assert.deepEqual(tabsFor(as('REVIEWER')), ['/requests', '/athletes']);
  assert.deepEqual(tabsFor(as('ADMIN')), ['/chats', '/requests']);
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
  for (const p of ['/approvals', '/applications', '/requests', '/requests?tab=INTERESTED', '/applications?tab=CONFIRM', '/students?tab=DISPUTED', '/renewals']) assert.equal(pushPath(p), p);
  assert.equal(pushPath('https://example.com'), '/');
  assert.equal(pushPath(undefined), '/');
});
