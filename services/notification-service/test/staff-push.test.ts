import assert from 'node:assert/strict';
import { test } from 'node:test';
import { goneTokens, STAFF_PUSH, UNIVERSITY_PUSH } from '../src/staff-push.ts';

test('only addresses Expo reports as gone are removed', () => {
  const tickets = [
    { status: 'ok' as const },
    { status: 'error' as const, details: { error: 'DeviceNotRegistered' } },
    { status: 'error' as const, details: { error: 'MessageRateExceeded' } },
  ];
  assert.deepEqual(goneTokens(['a', 'b', 'c'], tickets), ['b']);
  assert.deepEqual(goneTokens(['a', 'b'], []), []);
});

test('a message to a university opens a screen its app has', () => {
  const kinds = [...Object.values(UNIVERSITY_PUSH).map((p) => p.kind), 'UNIVERSITY_AWARD' as const];
  for (const k of kinds) assert.ok(['/', '/applications', '/requests', '/students'].includes(STAFF_PUSH[k].path), k);
});
