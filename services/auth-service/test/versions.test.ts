import assert from 'node:assert/strict';
import { test } from 'node:test';
import { olderThan } from '../src/versions.ts';

test('app versions compare by number, not by text', () => {
  assert.equal(olderThan('1.9.0', '1.10.0'), true);
  assert.equal(olderThan('1.10.0', '1.9.9'), false);
  assert.equal(olderThan('2.0.0', '1.9.9'), false);
  assert.equal(olderThan('1.0.0', '1.0.0'), false);
  assert.equal(olderThan('unknown', '1.0.0'), true);
});
