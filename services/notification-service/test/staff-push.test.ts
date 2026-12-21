import assert from 'node:assert/strict';
import { test } from 'node:test';
import { goneTokens } from '../src/staff-push.ts';

test('only addresses Expo reports as gone are removed', () => {
  const tickets = [
    { status: 'ok' as const },
    { status: 'error' as const, details: { error: 'DeviceNotRegistered' } },
    { status: 'error' as const, details: { error: 'MessageRateExceeded' } },
  ];
  assert.deepEqual(goneTokens(['a', 'b', 'c'], tickets), ['b']);
  assert.deepEqual(goneTokens(['a', 'b'], []), []);
});
